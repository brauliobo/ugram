import {mountVueRegion, VueRegionMode} from '@/vue';
import {getFolderDialogs} from '@stores/dialogs';
import {appSettingsSource} from '@stores/appSettings';
import {communitiesStore} from '@stores/communities';
import {getPeers, peersSource} from '@stores/peers';
import ArchiveDialogSurface from '@components/archiveDialog/ArchiveDialog.vue';
import {openStoriesViewer} from '@components/stories/storyViewerMount';
import backend, {BACKEND_EVENTS} from '@backend';
import {FOLDER_ID_ARCHIVE} from '@backend/constants';

const limit = 10;

export const archiveDialogTagName = 'archive-dialog';

function getArchivedDialogIndex(dialog) {
  return backend.model.dialog.getIndex(dialog, backend.model.dialog.getIndexKey(FOLDER_ID_ARCHIVE));
}

function isArchivedDialog(dialog) {
  return backend.model.dialog.folderId(dialog) === FOLDER_ID_ARCHIVE;
}

function getChangedPeerKeys(change) {
  if(!change) return undefined;
  if(change.peerId !== undefined) return [String(change.peerId)];
  if(Array.isArray(change.peerIds)) return change.peerIds.map(String);
  return undefined;
}

function createArchiveDialogModel({onHasArchiveDialogChanged}) {
  let dialogs = [];
  let ready = false;
  let fetching;
  let disposed = false;
  let hasMore = false;
  let dialogRevision = 0;
  let fetchGeneration = 0;
  let detailsLoaded = false;
  let storiesSegments;
  let totalUnreadCount = 0;
  let lastProjectedKey;
  const listeners = new Set();
  const listenerSetter = [];

  const getVisibleDialogs = () => {
    const peers = getPeers();
    return dialogs
      .filter((dialog) => {
        const communityId = backend.model.peer.linkedCommunityId(peers[dialog.peerId]);
        const community = peers[communityId?.toPeerId(true)];
        return !(
          !backend.model.peer.isForbidden(community) &&
          backend.model.peer.isCommunity(community) &&
          !backend.model.peer.isLeft(community) &&
          backend.model.peer.isCollapsedInDialogs(community)
        );
      })
      .sort((a, b) => getArchivedDialogIndex(b) - getArchivedDialogIndex(a));
  };
  const getSnapshot = () => ({
    collapsed: !appSettingsSource.get().showArchiveInChatList,
    dialogs: getVisibleDialogs(),
    ready,
    segments: storiesSegments,
    totalUnreadCount
  });
  const hasArchiveDialog = () => Boolean(getVisibleDialogs().length > 0);
  const getProjectedSnapshotKey = (snapshot, visible) => {
    const peers = getPeers();
    const previewKey = snapshot.dialogs.slice(0, limit).map((dialog) => {
      const peer = peers[dialog.peerId];
      return `${dialog.peerId}:${backend.model.dialog.unreadCount(dialog) || 0}:${backend.model.peer.title(peer)}`;
    }).join('\x01');
    const segmentsKey = (snapshot.segments || [])
      .map((item) => `${item.peerId}:${item.segment?.type || ''}:${item.segment?.length || 0}`)
      .join(',');
    return `${snapshot.ready ? 1 : 0}|${visible ? 1 : 0}|${snapshot.collapsed ? 1 : 0}|${snapshot.totalUnreadCount}|${snapshot.dialogs.length}|${previewKey}|${segmentsKey}`;
  };
  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    const visible = Boolean(snapshot.dialogs.length > 0);
    const projectedKey = getProjectedSnapshotKey(snapshot, visible);
    if(projectedKey === lastProjectedKey) return;
    lastProjectedKey = projectedKey;
    listeners.forEach((listener) => listener(snapshot));
    if(visible || ready) onHasArchiveDialogChanged?.(visible);
  };
  const setDialogs = (next) => {
    ++dialogRevision;
    dialogs = next;
    emit();
  };
  const canKeepDialog = (dialog) => {
    if(!isArchivedDialog(dialog)) return false;
    const sorted = getVisibleDialogs();
    if(sorted.length < limit) return true;
    const last = sorted.at(-1);
    return !last || getArchivedDialogIndex(dialog) >= getArchivedDialogIndex(last);
  };
  const addDialog = (dialog) => setDialogs([
    ...dialogs.filter((item) => item.peerId !== dialog.peerId),
    dialog
  ]);
  const removeDialog = (dialog) => {
    const next = dialogs.filter((item) => item.peerId !== dialog.peerId);
    if(next.length === dialogs.length) return;
    setDialogs(next);
    if(next.length < limit && hasMore) {
      fetching = fetchDialogs();
    }
  };
  const updateDialog = (dialog) => canKeepDialog(dialog) ? addDialog(dialog) : removeDialog(dialog);

  const addListener = (event, listener) => listenerSetter.push(backend.events.on(event, listener));
  addListener(BACKEND_EVENTS.DIALOG_FLUSH, ({dialog}) => dialog && updateDialog(dialog));
  addListener(BACKEND_EVENTS.DIALOGS_MULTIUPDATE, (updates) => {
    for(const [, update] of updates) {
      if(backend.model.dialog.isDialog(update.dialog)) updateDialog(update.dialog);
    }
  });
  addListener(BACKEND_EVENTS.DIALOG_DROP, (dialog) => backend.model.dialog.isDialog(dialog) && removeDialog(dialog));
  addListener(BACKEND_EVENTS.DIALOG_UNREAD, ({dialog}) => backend.model.dialog.isDialog(dialog) && updateDialog(dialog));
  addListener(BACKEND_EVENTS.DIALOG_DRAFT, ({dialog, drop}) => {
    if(!backend.model.dialog.isDialog(dialog)) return;
    drop ? removeDialog(dialog) : updateDialog(dialog);
  });
  const onStoryEvent = (payload) => {
    if(disposed || !dialogs.length) return;
    const eventPeerId = payload?.peerId ?? payload;
    if(eventPeerId === undefined) return;
    const matchesArchived = dialogs.some((dialog) => dialog.peerId === eventPeerId) ||
      storiesSegments?.some((item) => item.peerId === eventPeerId);
    if(!matchesArchived) return;
    void refreshStoriesSegments();
  };
  addListener(BACKEND_EVENTS.FOLDER_UNREAD, ({id}) => id === FOLDER_ID_ARCHIVE && refreshUnreadCount());
  addListener(BACKEND_EVENTS.PEER_STORIES, onStoryEvent);
  addListener(BACKEND_EVENTS.STORIES_READ, onStoryEvent);
  addListener(BACKEND_EVENTS.STORY_DELETED, onStoryEvent);
  addListener(BACKEND_EVENTS.STORY_NEW, onStoryEvent);
  addListener(BACKEND_EVENTS.STORY_UPDATE, onStoryEvent);
  const unsubscribePeers = peersSource.subscribe((peerSnapshot) => {
    if(disposed || !dialogs.length) return;
    const changedKeys = getChangedPeerKeys(peerSnapshot?.change);
    if(changedKeys) {
      const peers = getPeers();
      const relevantKeys = new Set();
      for(const dialog of dialogs) {
        relevantKeys.add(String(dialog.peerId));
        const communityId = backend.model.peer.linkedCommunityId(peers[dialog.peerId]);
        if(communityId !== undefined) {
          relevantKeys.add(String(communityId.toPeerId(true)));
        }
      }
      if(!changedKeys.some((key) => relevantKeys.has(key))) {
        return;
      }
    }
    emit();
  });
  const unsubscribeCommunities = communitiesStore.subscribe(() => emit());
  const unsubscribeAppSettings = appSettingsSource.subscribe(({keys}) => {
    if(!keys.length || keys[0] === 'showArchiveInChatList') {
      emit();
    }
  });

  async function refreshUnreadCount() {
    if(disposed) return;
    const {unreadCount} = await backend.folders.getUnreadCount(FOLDER_ID_ARCHIVE, true);
    if(disposed) return;
    totalUnreadCount = unreadCount;
    emit();
  }

  async function refreshStoriesSegments() {
    if(disposed) return;
    const peerIds = getVisibleDialogs().map(({peerId}) => peerId);
    const result = await backend.stories.getPeersStoriesSegments(peerIds);
    if(disposed) return;
    storiesSegments = result
      .flatMap(({peerId, segments}) => segments?.length ? [{peerId, segment: segments.find(({type}) => type === 'close') || segments.find(({type}) => type === 'unread') || segments[0]}] : []);
    emit();
  }

  function fetchDialogs({withDetails = false} = {}) {
    const generation = ++fetchGeneration;
    const startRevision = dialogRevision;
    const shouldLoadDetails = withDetails || !detailsLoaded;
    return backend.dialogs.getDialogs({filterId: FOLDER_ID_ARCHIVE, limit})
    .then(async(result) => {
      if(disposed || generation !== fetchGeneration) return result;
      hasMore = !result.isEnd;
      const fetched = result.dialogs.filter((d) => backend.model.dialog.isDialog(d));
      ready = true;
      if(dialogRevision === startRevision) {
        dialogs = fetched;
      } else if(dialogs.length < limit && hasMore) {
        return fetchDialogs({withDetails: shouldLoadDetails});
      }
      if(shouldLoadDetails) {
        await Promise.all([refreshUnreadCount(), refreshStoriesSegments()]);
        if(disposed || generation !== fetchGeneration) return result;
        detailsLoaded = true;
      }
      emit();
      return result;
    });
  }

  async function ensureHydrated() {
    const local = getFolderDialogs(FOLDER_ID_ARCHIVE, limit).filter((d) => backend.model.dialog.isDialog(d));
    if(local.length) {
      dialogs = local;
      ready = true;
      emit();
    }
    if(fetching) return fetching;
    fetching = fetchDialogs({withDetails: true});
    return fetching;
  }

  const state = {
    get sortedDialogs() {
      return getVisibleDialogs().slice(0, limit);
    },
    get segments() {
      return storiesSegments;
    },
    get isReady() {
      return ready;
    },
    getSnapshot,
    ensureHydrated,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    openArchiveStories(target) {
      if(!target) return;
      void Promise.all(getVisibleDialogs().slice(0, limit).map(async({peerId}) => {
        const result = await backend.stories.getStoriesArchive({peerId, limit: 100});
        return {peerId, stories: result.stories || []};
      })).then(async(peerStories) => {
        const stories = peerStories.flatMap(({peerId, stories}) => stories.map((story) => ({...story, peerId})));
        if(!stories.length) return;
        openStoriesViewer({peerId: stories[0].peerId, stories, target});
      });
    }
  };

  return {
    state,
    hasArchiveDialog,
    dispose() {
      disposed = true;
      listeners.clear();
      listenerSetter.splice(0).forEach((cleanup) => cleanup());
      unsubscribePeers();
      unsubscribeCommunities();
      unsubscribeAppSettings();
    }
  };
}

export function createArchiveDialogState(options) {
  const model = createArchiveDialogModel(options);
  return {
    state: model.state,
    hasArchiveDialog: () => model.hasArchiveDialog(),
    dispose: model.dispose
  };
}

class ArchiveDialog extends HTMLElement {
  constructor() {
    super();
    this.controls = {};
    this.savedProps = {};
    this.mountPoint = document.createElement('div');
    this.mountPoint.className = 'archive-dialog-vue-host';
    this.append(this.mountPoint);
  }
  feedProps(props) {
    Object.assign(this.savedProps, props);
  }
  connectedCallback() {
    this.mount();
  }
  disconnectedCallback() {
    this.unmount();
  }
  mount() {
    if(this.mountHandle || !this.savedProps.state) return;
    this.classList.add('row', 'no-wrap', 'row-with-padding', 'row-clickable', 'hover-effect', 'rp', 'chatlist-chat', 'chatlist-chat-bigger', 'row-big');
    this.controls.openStory = () => this.savedProps.state.openArchiveStories(this.mountPoint.querySelector('.archive-dialog-media'));
    this.mountHandle = mountVueRegion({
      component: ArchiveDialogSurface,
      mode: VueRegionMode.PURE_VAPOR,
      props: {state: this.savedProps.state, controls: this.controls},
      target: this.mountPoint
    });
  }
  unmount() {
    this.mountHandle?.unmount();
    this.mountHandle = undefined;
    this.mountPoint.replaceChildren();
  }
}

if(!customElements.get(archiveDialogTagName)) customElements.define(archiveDialogTagName, ArchiveDialog);

export {ArchiveDialog};
export default ArchiveDialog;
