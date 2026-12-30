import {mountVueRegion, VueRegionMode} from '@/vue';
import ChatRequestsPlate from '@/vue/chat/ChatRequestsPlate.vue';
import StackedAvatars from '@components/stackedAvatars';
import appSidebarRight from '@components/sidebarRight';
import {AppChatRequestsTab} from '@components/solidJsTabs/tabs';
import fromLocalThenFetch from '@helpers/fromLocalThenFetch';
import {fullPeersStore, getCachedFullPeer} from '@stores/fullPeers';
import {ONE_DAY} from '@helpers/date';
import {getMiddleware} from '@helpers/middleware';
import {createTopbarPlate} from '@components/chat/topbarPlate';

const AVATAR_SIZE = 40;

export default function createChatRequestsPlate(topbar, chat, managers) {
  let currentPeerId;
  let currentData;
  let pendingAvatarsMiddleware;
  let destroyed = false;
  let snapshot = {avatarsContainer: null, length: 0, hasData: false};
  const subscribers = new Set();

  const clearPendingMiddleware = () => {
    pendingAvatarsMiddleware?.destroy();
    pendingAvatarsMiddleware = undefined;
  };

  const createAvatarsMiddleware = () => {
    const parentMiddleware = chat.middlewareHelper?.get();
    if(parentMiddleware && parentMiddleware()) {
      return parentMiddleware.create();
    }
    return getMiddleware();
  };

  const publish = () => {
    snapshot = {
      avatarsContainer: currentData?.avatars?.container || null,
      length: currentData?.length || 0,
      hasData: !!currentData
    };
    subscribers.forEach((subscriber) => subscriber(snapshot));
  };

  const controller = {
    getSnapshot: () => snapshot,
    subscribe(subscriber) {
      subscribers.add(subscriber);
      return () => subscribers.delete(subscriber);
    }
  };

  const onOpen = async() => {
    if(appSidebarRight.isTabExists(AppChatRequestsTab)) return;
    const tab = appSidebarRight.createTab(AppChatRequestsTab);
    await tab.open(chat.peerId.toChatId());
    appSidebarRight.toggleSidebar(true);
  };

  const onClose = () => {
    if(currentPeerId !== undefined) chat.setAppState('hideChatJoinRequests', currentPeerId, Date.now());
    unset(currentPeerId);
  };

  const host = document.createElement('div');
  host.dataset.vueMountOwner = 'chat-requests-plate';
  host.style.display = 'contents';

  const plate = createTopbarPlate({
    modifier: 'requests',
    height: 48,
    onVisibilityChange: () => topbar.setFloating(),
    render: () => host
  });

  const mountHandle = mountVueRegion({
    component: ChatRequestsPlate,
    target: host,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      controller,
      onOpen,
      onClose
    }
  });

  const unset = (peerId) => {
    clearPendingMiddleware();
    currentPeerId = peerId;
    currentData?.avatarsMiddleware.destroy();
    currentData = undefined;
    publish();
    plate.setHidden(true);
  };

  const set = async(peerId, peerIds, length) => {
    clearPendingMiddleware();
    if(destroyed) return () => {};
    if(!peerIds.length) return () => unset(peerId);
    const avatarsMiddleware = pendingAvatarsMiddleware = createAvatarsMiddleware();
    const middleware = avatarsMiddleware.get();
    const avatars = new StackedAvatars({avatarSize: AVATAR_SIZE, middleware});
    const loadPromises = [];
    avatars.render(peerIds, loadPromises);
    await Promise.all(loadPromises);
    if(destroyed || !middleware()) {
      if(pendingAvatarsMiddleware === avatarsMiddleware) {
        pendingAvatarsMiddleware = undefined;
      }
      avatarsMiddleware.destroy();
      return () => {};
    }
    return () => {
      if(destroyed || !middleware()) {
        avatarsMiddleware.destroy();
        return;
      }
      if(pendingAvatarsMiddleware === avatarsMiddleware) {
        pendingAvatarsMiddleware = undefined;
      }
      currentData?.avatarsMiddleware.destroy();
      currentPeerId = peerId;
      currentData = {peerId, avatars, avatarsMiddleware, length};
      publish();
      plate.setHidden(false);
    };
  };

  const setPeerId = (peerId) => {
    clearPendingMiddleware();
    const apply = (peerFull) => {
      const recentRequesters = peerFull?.recent_requesters;
      const hidden = chat.appState.hideChatJoinRequests[peerId];
      if(recentRequesters && (!hidden || Date.now() - hidden >= ONE_DAY)) {
        return set(peerId, recentRequesters.slice(0, 3).map((userId) => userId.toPeerId(false)), peerFull.requests_pending);
      }
      return set(peerId, [], 0);
    };
    const painted = fromLocalThenFetch(getCachedFullPeer(peerId), () => fullPeersStore.request(peerId));
    return {cached: painted.cached, result: painted.result.then(apply)};
  };

  return {
    ...plate,
    set,
    unset,
    setPeerId,
    destroy: () => {
      destroyed = true;
      clearPendingMiddleware();
      mountHandle.unmount();
      subscribers.clear();
      currentData?.avatarsMiddleware.destroy();
      currentData = undefined;
      host.remove();
      plate.destroy();
    }
  };
}
