import I18n from '@lib/langPack';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import {getForumTopic} from '@stores/dialogs';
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
import backend from '@backend';

function topicTitle(topic, fallback) {
  if(typeof topic?.title === 'string') return topic.title;
  if(topic?.title?.text) return topic.title.text;
  return fallback;
}

function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function mapTopicDialog(topic, peerId, isMonoforum) {
  const threadId = topic.id ?? topic.peerId;
  const title = topicTitle(topic, `Topic ${threadId}`);
  const topicIcon = backend.model.dialog.topicIcon(topic);
  return {
    key: `${peerId}_${threadId}`,
    id: threadId,
    peerId,
    threadId,
    title,
    iconColor: topicIcon?.color,
    iconEmojiId: topicIcon?.emojiId,
    source: topic,
    isMonoforum,
    monoforumPeerId: isMonoforum ? topic.peerId : undefined
  };
}

export function createForwardPickerController(options) {
  const listeners = new Set();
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
  const selectedTopicMetaByKey = new Map();
  let activeForumPeerId;
  let activeForumIsMonoforum = false;
  let cachedRecentChatRows = [];
  let topics = [];
  let topicQuery = '';
  let searchedTopics = null;
  let topicSearchTimer;
  let topicSearchToken = 0;
  let topicLoading = false;
  let topicError;
  let disposed = false;
  let limit;

  const peerSelector = createPeerSelectorController({
    chatRightsActions: options.chatRightsActions,
    contactsDialogFallback: false,
    customLoader: options.customLoader,
    debounce: options.debounce,
    exceptSelf: options.exceptSelf,
    filterPeerTypeBy: options.filterPeerTypeBy,
    folderId: options.folderId,
    includeArchived: options.includeArchived,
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
      const titles = entry.items.map((item) => getPeerDisplayName(backend.peers.peekPeer(item.peerId), {fallback: String(item.peerId)}));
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

  function resolveSelectedTopicForPeer(peerId) {
    const selectedItem = selected.find((item) => item.peerId === peerId && item.threadId !== undefined);
    if(!selectedItem) {
      return null;
    }
    const storedMeta = selectedTopicMetaByKey.get(selectedItem.key);
    if(storedMeta) {
      return {...storedMeta};
    }
    const cachedTopic = getForumTopic(peerId, selectedItem.threadId);
    if(cachedTopic) {
      const topicIcon = backend.model.dialog.topicIcon(cachedTopic);
      return {
        id: cachedTopic.id ?? selectedItem.threadId,
        threadId: selectedItem.threadId,
        title: topicTitle(cachedTopic, `Topic ${selectedItem.threadId}`),
        iconColor: topicIcon?.color,
        iconEmojiId: topicIcon?.emojiId,
        source: cachedTopic,
        isMonoforum: false,
        monoforumPeerId: undefined
      };
    }
    return {
      id: selectedItem.threadId,
      threadId: selectedItem.threadId,
      title: `Topic ${selectedItem.threadId}`,
      iconColor: undefined,
      iconEmojiId: undefined,
      source: undefined,
      isMonoforum: false,
      monoforumPeerId: undefined
    };
  }

  function formatRecipientRow(row) {
    const peer = backend.peers.peekPeer(row.peerId);
    const isSavedMessages = Boolean(backend.session.peekMyId() && row.peerId === backend.session.peekMyId());
    return {
      ...row,
      isForum: backend.model.peer.isForum(peer),
      isBotforum: backend.model.peer.isBotForumView(peer),
      isSavedMessages,
      selected: selectedForPeer(row.peerId),
      selectedTopic: resolveSelectedTopicForPeer(row.peerId),
      title: isSavedMessages ?
        I18n.format('SavedMessages', true) :
        getPeerDisplayName(peer, {fallback: String(row.peerId)})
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
    let belowSearchRecentTopics = [];
    const trimmedTopicQuery = topicQuery.trim();
    if(mode === 'topics') {
      const forumRecentTargets = recentTargets.filter(
        (target) => target.peerId === activeForumPeerId && target.threadId !== undefined
      );
      if(!trimmedTopicQuery) {
        const partitionedTopics = partitionByRecentTargets(topics, forumRecentTargets, {matchBy: 'threadId'});
        recentTopics = partitionedTopics.recent;
        remainingTopics = partitionedTopics.remaining;
        orderedTopics = [...recentTopics, ...remainingTopics];
      } else {
        const needle = normalizeSearchText(trimmedTopicQuery);
        const seenKeys = new Set();
        const matched = [];
        for(const topic of topics) {
          if(normalizeSearchText(topic.title).includes(needle)) {
            seenKeys.add(topic.key);
            matched.push(topic);
          }
        }
        if(Array.isArray(searchedTopics)) {
          for(const topic of searchedTopics) {
            if(!seenKeys.has(topic.key)) {
              seenKeys.add(topic.key);
              matched.push(topic);
            }
          }
        }
        const partitionedMatched = partitionByRecentTargets(matched, forumRecentTargets, {matchBy: 'threadId'});
        orderedTopics = [...partitionedMatched.recent, ...partitionedMatched.remaining];
        recentTopics = [];
        remainingTopics = orderedTopics;

        const unmatched = topics.filter((topic) => !seenKeys.has(topic.key));
        const partitionedUnmatched = partitionByRecentTargets(unmatched, forumRecentTargets, {matchBy: 'threadId'});
        belowSearchRecentTopics = [...partitionedUnmatched.recent, ...partitionedUnmatched.remaining];
      }
    }

    return {
      activeForumPeerId,
      belowSearchRecentRows,
      belowSearchRecentTopics,
      error: mode === 'topics' ? topicError : base.error,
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
      topicQuery,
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

  function resetTopicSearchState() {
    clearTimeout(topicSearchTimer);
    topicSearchTimer = undefined;
    ++topicSearchToken;
    topicQuery = '';
    searchedTopics = null;
    topicError = undefined;
  }

  async function loadTopics(peerId) {
    resetTopicSearchState();
    const token = topicSearchToken;
    topicLoading = true;
    topics = [];
    emit();
    try {
      const cachedPeer = backend.peers.peekPeer(peerId);
      const isForum = backend.model.peer.isForum(cachedPeer);
      const isBotforum = backend.model.peer.isBotForumView(cachedPeer);
      let isMonoforum = false;
      if(peerId.isAnyChat?.() && !isForum && !isBotforum) {
        const loadedPeer = cachedPeer || await backend.peers.get(peerId);
        isMonoforum = backend.model.peer.isMonoforum(loadedPeer) &&
          backend.model.peer.canManageDirectMessages(loadedPeer, backend.peers.peek);
      }
      activeForumIsMonoforum = !!isMonoforum;
      const result = isMonoforum ?
        await backend.monoforums.getDialogs({parentPeerId: peerId, limit: 100}) :
        await backend.dialogs.getDialogs({filterId: peerId, limit: 100, skipMigrated: true});
      if(disposed || activeForumPeerId !== peerId || token !== topicSearchToken) {
        return;
      }
      const dialogs = result.dialogs || [];
      topics = dialogs.map((topic) => mapTopicDialog(topic, peerId, isMonoforum));
    } catch(error) {
      if(!disposed && activeForumPeerId === peerId && token === topicSearchToken) {
        topicError = error;
      }
    } finally {
      if(!disposed && activeForumPeerId === peerId && token === topicSearchToken) {
        topicLoading = false;
        emit();
      }
    }
  }

  function setTopicQuery(value) {
    const nextQuery = typeof value === 'string' ? value : String(value ?? '');
    topicQuery = nextQuery;
    topicError = undefined;
    clearTimeout(topicSearchTimer);
    topicSearchTimer = undefined;
    const token = ++topicSearchToken;
    const trimmed = nextQuery.trim();
    if(!trimmed) {
      searchedTopics = null;
      topicLoading = false;
      emit();
      return;
    }
    searchedTopics = null;
    emit();
    const peerId = activeForumPeerId;
    if(peerId === undefined || activeForumIsMonoforum) {
      return;
    }
    topicSearchTimer = setTimeout(async() => {
      topicSearchTimer = undefined;
      if(disposed || activeForumPeerId !== peerId || token !== topicSearchToken) {
        return;
      }
      try {
        const result = await backend.dialogs.getDialogs({
          filterId: peerId,
          limit: 50,
          query: trimmed,
          skipMigrated: true
        });
        if(disposed || activeForumPeerId !== peerId || token !== topicSearchToken) {
          return;
        }
        const dialogs = result?.dialogs || [];
        searchedTopics = dialogs.map((topic) => mapTopicDialog(topic, peerId, false));
        emit();
      } catch(_error) {
        // Local topic filtering already rendered matching loaded topics.
      }
    }, options.debounce ?? 200);
  }

  async function activatePeer(peerId) {
    const cachedPeer = backend.peers.peekPeer(peerId);
    const isForum = backend.model.peer.isForum(cachedPeer);
    const isBotforum = backend.model.peer.isBotForumView(cachedPeer);
    let isMonoforum = false;
    if(peerId.isAnyChat?.() && !isForum && !isBotforum) {
      const loadedPeer = cachedPeer || await backend.peers.get(peerId);
      isMonoforum = backend.model.peer.isMonoforum(loadedPeer) &&
        backend.model.peer.canManageDirectMessages(loadedPeer, backend.peers.peek);
    }
    if(shouldOpenForumTopicSelector({
      isBotforum,
      isForum,
      isMonoforum,
      useTopics
    })) {
      activeForumPeerId = peerId;
      await loadTopics(peerId);
      return false;
    }
    return toggle({key: String(peerId), peerId});
  }

  function back() {
    activeForumPeerId = undefined;
    activeForumIsMonoforum = false;
    topics = [];
    topicLoading = false;
    resetTopicSearchState();
    emit();
  }

  function activateTopic(topic) {
    if(activeForumPeerId === undefined) return false;
    selectedTopicMetaByKey.set(topic.key, {
      id: topic.id ?? topic.threadId,
      threadId: topic.threadId,
      title: topic.title,
      iconColor: topic.iconColor,
      iconEmojiId: topic.iconEmojiId,
      source: topic.source,
      isMonoforum: !!topic.isMonoforum,
      monoforumPeerId: topic.monoforumPeerId
    });
    const changed = toggle({
      key: topic.key,
      peerId: activeForumPeerId,
      threadId: topic.threadId
    });
    if(changed) {
      back();
    }
    return changed;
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
    back,
    destroy() {
      if(disposed) return;
      disposed = true;
      clearTimeout(topicSearchTimer);
      topicSearchTimer = undefined;
      ++topicSearchToken;
      peerSelector.destroy();
      listeners.clear();
    },
    getPeerTitle(peerId) {
      return getPeerDisplayName(backend.peers.peekPeer(peerId), {fallback: String(peerId)});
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
    setTopicQuery,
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
