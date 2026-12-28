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
  let snapshot = {avatarsContainer: null, length: 0, hasData: false};
  const subscribers = new Set();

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
    currentPeerId = peerId;
    currentData?.avatarsMiddleware.destroy();
    currentData = undefined;
    publish();
    plate.setHidden(true);
  };

  const set = async(peerId, peerIds, length) => {
    if(!peerIds.length) return () => unset(peerId);
    const avatarsMiddleware = getMiddleware();
    const avatars = new StackedAvatars({avatarSize: AVATAR_SIZE, middleware: avatarsMiddleware.get()});
    const loadPromises = [];
    avatars.render(peerIds, loadPromises);
    await Promise.all(loadPromises);
    return () => {
      currentData?.avatarsMiddleware.destroy();
      currentPeerId = peerId;
      currentData = {peerId, avatars, avatarsMiddleware, length};
      publish();
      plate.setHidden(false);
    };
  };

  const setPeerId = (peerId) => {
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
      mountHandle.unmount();
      subscribers.clear();
      currentData?.avatarsMiddleware.destroy();
      host.remove();
      plate.destroy();
    }
  };
}
