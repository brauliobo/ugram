import apiManagerProxy from '@lib/apiManagerProxy';
import {createPeerSelectorController} from '@components/vueTabs/peerSelectorController';
import {shouldOpenForumTopicSelector, updateForwardSelection} from '@components/popups/forwardShareSelection';
import {
  getRecentForwardLists,
  getRecentForwardTargets,
  isRecentForwardListSelected,
  partitionByRecentTargets,
  removeRecentForwardList,
  toggleRecentForwardListSelection
} from '@components/popups/recentForwardLists';

function peerTitle(peer, peerId) {
  if(peer?._ === 'user') {
    return [peer.first_name, peer.last_name].filter(Boolean).join(' ') || peer.username || String(peerId);
  }
  return peer?.title || String(peerId);
}

function topicTitle(topic, fallback) {
  if(typeof topic.title === 'string') return topic.title;
  if(topic.title?.text) return topic.title.text;
  return fallback;
}

export function createForwardPickerController(options) {
  const listeners = new Set();
  const managers = options.managers;
  const useTopics = options.useTopics !== false;
  const showRecentLists = options.showRecentLists !== false && options.multiSelect !== false;
  const recentListsStorage = options.storage;
  const selected = [];
  let storedRecentLists = showRecentLists ? getRecentForwardLists({storage: recentListsStorage}) : [];
  const selectorFacade = {
    onStarsAmountUpdate: undefined,
    getSelected: () => selected.slice(),
    removeBatch: (items) => {
      const keys = new Set(items);
      selected.splice(0, selected.length, ...selected.filter((item) => !keys.has(item.key)));
      emit();
    },
    starsAmountByPeer: new Map()
  };
  let activeForumPeerId;
  let cachedRecentChatRows = [];
  let topics = [];
  let topicLoading = false;
  let disposed = false;
  let limit;

  const peerSelector = createPeerSelectorController({
    contactsDialogFallback: false,
    customLoader: options.customLoader,
    debounce: options.debounce,
    exceptSelf: options.exceptSelf,
    filterPeerTypeBy: options.filterPeerTypeBy,
    folderId: options.folderId,
    includeArchived: options.includeArchived,
    managers,
    peerTypes: options.peerTypes,
    selfPeerId: options.selfPeerId,
    onLimitReached: options.onLimitReached
  });

  function selectedForPeer(peerId) {
    return selected.some((item) => item.peerId === peerId);
  }

  function formatRecentLists() {
    if(!showRecentLists || !storedRecentLists.length) {
      return [];
    }
    return storedRecentLists.map((entry) => {
      const peerIds = [...new Set(entry.items.map((item) => item.peerId))];
      const titles = entry.items.map((item) => peerTitle(apiManagerProxy.getPeer(item.peerId), item.peerId));
      const label = titles.slice(0, 2).join(', ');
      return {
        id: entry.id,
        items: entry.items.map((item) => ({...item})),
        peerIds,
        avatarPeerIds: peerIds.slice(0, 3),
        label,
        tooltip: titles.join(', '),
        count: entry.items.length,
        selected: isRecentForwardListSelected(entry, selected)
      };
    });
  }

  function formatRecipientRow(row) {
    const peer = apiManagerProxy.getPeer(row.peerId);
    return {
      ...row,
      isForum: !!peer?.pFlags?.forum,
      isBotforum: apiManagerProxy.isBotforum(row.peerId),
      selected: selectedForPeer(row.peerId),
      title: peerTitle(peer, row.peerId)
    };
  }

  function updateCachedRecentChatRows(base) {
    if(!base.query && base.rows.length > 0) {
      cachedRecentChatRows = base.rows.slice();
    }
  }

  function getSnapshot() {
    const base = peerSelector.getSnapshot();
    updateCachedRecentChatRows(base);

    const recentTargets = getRecentForwardTargets({storage: recentListsStorage});
    const rawRows = base.rows.map(formatRecipientRow);
    const mode = activeForumPeerId === undefined ? 'recipients' : 'topics';

    let rows = rawRows;
    let recentTargetRows = [];
    let remainingRows = rawRows;
    let belowSearchRecentRows = [];

    if(!base.query) {
      const partitioned = partitionByRecentTargets(rawRows, recentTargets, {matchBy: 'peerId'});
      recentTargetRows = partitioned.recent;
      remainingRows = partitioned.remaining;
      rows = [...recentTargetRows, ...remainingRows];
    } else if(cachedRecentChatRows.length > 0) {
      const searchPeerIds = new Set(rawRows.map((row) => row.peerId));
      const cachedFiltered = cachedRecentChatRows
        .filter((row) => !searchPeerIds.has(row.peerId))
        .map(formatRecipientRow);
      const partitionedCached = partitionByRecentTargets(cachedFiltered, recentTargets, {matchBy: 'peerId'});
      belowSearchRecentRows = [...partitionedCached.recent, ...partitionedCached.remaining];
    }

    let recentTopics = [];
    let remainingTopics = topics.slice();
    let orderedTopics = remainingTopics;
    if(mode === 'topics') {
      const forumRecentTargets = recentTargets.filter(
        (target) => target.peerId === activeForumPeerId && target.threadId !== undefined
      );
      const partitionedTopics = partitionByRecentTargets(topics, forumRecentTargets, {matchBy: 'threadId'});
      recentTopics = partitionedTopics.recent;
      remainingTopics = partitionedTopics.remaining;
      orderedTopics = [...recentTopics, ...remainingTopics];
    }

    return {
      activeForumPeerId,
      belowSearchRecentRows,
      error: base.error,
      isEnd: base.isEnd,
      loading: base.loading || topicLoading,
      mode,
      query: base.query,
      recentLists: formatRecentLists(),
      recentTargetRows,
      recentTopics,
      remainingRows,
      remainingTopics,
      rows,
      selected: selected.slice(),
      topics: orderedTopics
    };
  }

  function emit() {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  }

  function toggle(item) {
    if(limit && selected.length >= limit && !selected.some((value) => value.key === item.key)) {
      options.onLimitReached?.();
      return false;
    }
    const next = updateForwardSelection(selected, item, !selected.some((value) => value.key === item.key));
    selected.splice(0, selected.length, ...next);
    emit();
    options.onSelectionChange?.(selected.slice());
    return true;
  }

  async function loadTopics(peerId) {
    topicLoading = true;
    topics = [];
    emit();
    try {
      const isMonoforum = peerId.isAnyChat?.() &&
        !apiManagerProxy.isForum(peerId) &&
        !apiManagerProxy.isBotforum(peerId) &&
        await managers.appPeersManager.canManageDirectMessages(peerId) &&
        await managers.appPeersManager.isMonoforum(peerId);
      const result = isMonoforum ?
        await managers.monoforumDialogsStorage.getDialogs({parentPeerId: peerId, limit: 50}) :
        await managers.dialogsStorage.getDialogs({filterId: peerId, limit: 50, skipMigrated: true});
      const dialogs = result.dialogs || [];
      topics = dialogs.map((topic) => {
        const threadId = topic.id ?? topic.peerId;
        const title = topicTitle(topic, `Topic ${threadId}`);
        return {
          key: `${peerId}_${threadId}`,
          id: threadId,
          peerId,
          threadId,
          title,
          icon_color: topic.icon_color,
          icon_emoji_id: topic.icon_emoji_id,
          isMonoforum,
          monoforumPeerId: isMonoforum ? topic.peerId : undefined
        };
      });
    } finally {
      topicLoading = false;
      emit();
    }
  }

  async function activatePeer(peerId) {
    const peer = apiManagerProxy.getPeer(peerId);
    const isMonoforum = peerId.isAnyChat?.() &&
      !apiManagerProxy.isForum(peerId) &&
      !apiManagerProxy.isBotforum(peerId) &&
      await managers.appPeersManager.canManageDirectMessages(peerId) &&
      await managers.appPeersManager.isMonoforum(peerId);
    if(shouldOpenForumTopicSelector({
      isBotforum: apiManagerProxy.isBotforum(peerId),
      isForum: !!peer?.pFlags?.forum,
      isMonoforum,
      useTopics
    })) {
      activeForumPeerId = peerId;
      await loadTopics(peerId);
      return false;
    }
    return toggle({key: String(peerId), peerId});
  }

  function activateTopic(topic) {
    if(activeForumPeerId === undefined) return false;
    return toggle({
      key: topic.key,
      peerId: activeForumPeerId,
      threadId: topic.threadId
    });
  }

  function applyRecentList(listIdOrItems) {
    let items;
    if(Array.isArray(listIdOrItems)) {
      items = listIdOrItems;
    } else if(typeof listIdOrItems === 'string') {
      const found = storedRecentLists.find((entry) => entry.id === listIdOrItems);
      items = found?.items;
    } else if(listIdOrItems && Array.isArray(listIdOrItems.items)) {
      items = listIdOrItems.items;
    }
    if(!items?.length) {
      return false;
    }
    const next = toggleRecentForwardListSelection(selected, items);
    if(limit && next.length > limit) {
      options.onLimitReached?.();
      const capped = next.slice(0, limit);
      if(capped.length === selected.length) {
        return false;
      }
      selected.splice(0, selected.length, ...capped);
      emit();
      options.onSelectionChange?.(selected.slice());
      return true;
    }
    selected.splice(0, selected.length, ...next);
    emit();
    options.onSelectionChange?.(selected.slice());
    return true;
  }

  function removeRecentList(listId) {
    storedRecentLists = removeRecentForwardList(listId, {storage: recentListsStorage});
    emit();
    return storedRecentLists;
  }

  return {
    activatePeer,
    activateTopic,
    applyRecentList,
    back() {
      activeForumPeerId = undefined;
      topics = [];
      emit();
    },
    destroy() {
      if(disposed) return;
      disposed = true;
      peerSelector.destroy();
      listeners.clear();
    },
    getPeerTitle(peerId) {
      return peerTitle(apiManagerProxy.getPeer(peerId), peerId);
    },
    getSelected() {
      return selected.slice();
    },
    getSnapshot,
    async loadMore() {
      const result = await peerSelector.loadMore();
      updateCachedRecentChatRows(peerSelector.getSnapshot());
      return result;
    },
    removeBatch(items) {
      const keys = new Set(items);
      selected.splice(0, selected.length, ...selected.filter((item) => !keys.has(item.key)));
      emit();
    },
    removeRecentList,
    setFolderId() {},
    setLimit(value, onLimitReached) {
      limit = value;
      if(onLimitReached) options.onLimitReached = onLimitReached;
    },
    setQuery(value) {
      updateCachedRecentChatRows(peerSelector.getSnapshot());
      peerSelector.setQuery(value);
    },
    setSelected(values) {
      selected.splice(0, selected.length, ...values);
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      const unsubscribeBase = peerSelector.subscribe(emit);
      return () => {
        listeners.delete(listener);
        unsubscribeBase();
      };
    },
    toggle(item) {
      return toggle(item);
    },
    selector: selectorFacade
  };
}
