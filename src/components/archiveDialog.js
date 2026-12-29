import {mountVueRegion, VueRegionMode} from '@/vue';
import getLinkedCommunityId from '@appManagers/utils/communities/getLinkedCommunityId';
import isCollapsedCommunity from '@appManagers/utils/communities/isCollapsedCommunity';
import {FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import getDialogIndex from '@lib/appManagers/utils/dialogs/getDialogIndex';
import getDialogIndexKey from '@lib/appManagers/utils/dialogs/getDialogIndexKey';
import {isDialog} from '@lib/appManagers/utils/dialogs/isDialog';
import rootScope from '@lib/rootScope';
import {getFolderDialogs} from '@stores/dialogs';
import {appSettingsSource} from '@stores/appSettings';
import {communitiesStore} from '@stores/communities';
import {getPeers, peersSource} from '@stores/peers';
import ArchiveDialogSurface from '@components/archiveDialog/ArchiveDialog.vue';
import {openStoriesViewer} from '@components/stories/storyViewerMount';

const limit = 10;

export const archiveDialogTagName = 'archive-dialog';

function getArchivedDialogIndex(dialog) {
  return getDialogIndex(dialog, getDialogIndexKey(FOLDER_ID_ARCHIVE));
}

function isArchivedDialog(dialog) {
  return dialog?.folder_id === FOLDER_ID_ARCHIVE;
}

function createArchiveDialogModel({onHasArchiveDialogChanged}) {
  let dialogs = [];
  let ready = false;
  let fetching;
  let disposed = false;
  let storiesSegments;
  let totalUnreadCount = 0;
  const listeners = new Set();
  const listenerSetter = [];

  const getVisibleDialogs = () => {
    const peers = getPeers();
    return dialogs
      .filter((dialog) => {
        const communityId = getLinkedCommunityId(peers[dialog.peerId]);
        return !isCollapsedCommunity(peers[communityId?.toPeerId(true)]);
      })
      .sort((a, b) => getArchivedDialogIndex(b) - getArchivedDialogIndex(a));
  };
  const getSnapshot = () => ({
    dialogs: getVisibleDialogs(),
    ready,
    segments: storiesSegments,
    totalUnreadCount
  });
  const hasArchiveDialog = () => Boolean(appSettingsSource.get().showArchiveInChatList && getVisibleDialogs().length > 0);
  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
    const visible = hasArchiveDialog();
    if(ready || !visible) onHasArchiveDialogChanged?.(visible);
  };
  const setDialogs = (next) => {
    dialogs = next;
    emit();
  };
  const canKeepDialog = (dialog) => {
    if(!isArchivedDialog(dialog)) return false;
    const sorted = getVisibleDialogs();
    const last = sorted.at(-1);
    return !last || getArchivedDialogIndex(dialog) >= getArchivedDialogIndex(last);
  };
  const addDialog = (dialog) => setDialogs([
    ...dialogs.filter((item) => item.peerId !== dialog.peerId),
    dialog
  ]);
  const removeDialog = (dialog) => setDialogs(dialogs.filter((item) => item.peerId !== dialog.peerId));
  const updateDialog = (dialog) => canKeepDialog(dialog) ? addDialog(dialog) : removeDialog(dialog);

  const addListener = (event, listener) => {
    rootScope.addEventListener(event, listener);
    listenerSetter.push(() => rootScope.removeEventListener(event, listener));
  };
  addListener('dialog_flush', ({dialog}) => dialog && updateDialog(dialog));
  addListener('dialogs_multiupdate', (updates) => {
    for(const [, update] of updates) {
      if(isDialog(update.dialog)) updateDialog(update.dialog);
    }
  });
  addListener('dialog_drop', (dialog) => isDialog(dialog) && removeDialog(dialog));
  addListener('dialog_unread', ({dialog}) => isDialog(dialog) && updateDialog(dialog));
  addListener('dialog_draft', ({dialog, drop}) => {
    if(!isDialog(dialog)) return;
    drop ? removeDialog(dialog) : updateDialog(dialog);
  });
  addListener('folder_unread', ({id}) => id === FOLDER_ID_ARCHIVE && refreshUnreadCount());
  addListener('peer_stories', refreshStoriesSegments);
  addListener('stories_read', refreshStoriesSegments);
  addListener('story_deleted', refreshStoriesSegments);
  addListener('story_new', refreshStoriesSegments);
  addListener('story_update', refreshStoriesSegments);
  const unsubscribePeers = peersSource.subscribe(() => emit());
  const unsubscribeCommunities = communitiesStore.subscribe(() => emit());
  const unsubscribeAppSettings = appSettingsSource.subscribe(({keys}) => {
    if(!keys.length || keys[0] === 'showArchiveInChatList') {
      emit();
    }
  });

  async function refreshUnreadCount() {
    if(disposed) return;
    const {unreadCount} = await rootScope.managers.dialogsStorage.getFolderUnreadCount(FOLDER_ID_ARCHIVE, true);
    if(disposed) return;
    totalUnreadCount = unreadCount;
    emit();
  }

  async function refreshStoriesSegments() {
    const peerIds = getVisibleDialogs().map(({peerId}) => peerId);
    storiesSegments = (await rootScope.managers.appStoriesManager.getPeersStoriesSegments(peerIds))
      .flatMap(({peerId, segments}) => segments?.length ? [{peerId, segment: segments.find(({type}) => type === 'close') || segments.find(({type}) => type === 'unread') || segments[0]}] : []);
    emit();
  }

  async function ensureHydrated() {
    const local = getFolderDialogs(FOLDER_ID_ARCHIVE, limit).filter(isDialog);
    if(local.length) {
      dialogs = local;
      ready = true;
      emit();
    }
    if(fetching) return fetching;
    fetching = rootScope.managers.dialogsStorage.getDialogs({filterId: FOLDER_ID_ARCHIVE, limit})
      .then(async(result) => {
        if(disposed) return result;
        dialogs = result.dialogs.filter(isDialog);
        ready = true;
        await Promise.all([refreshUnreadCount(), refreshStoriesSegments()]);
        emit();
        return result;
      });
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
        const result = await rootScope.managers.appStoriesManager.getStoriesArchive(peerId, 100);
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
