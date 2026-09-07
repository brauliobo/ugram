import I18n from '@lib/langPack';
import StackedAvatars from '@components/stackedAvatars';
import appSidebarRight from '@components/sidebarRight';
import {AppChatRequestsTab} from '@components/solidJsTabs/tabs';
import fromLocalThenFetch from '@helpers/fromLocalThenFetch';
import {getCachedFullPeer, getFullPeerAccessor} from '@stores/fullPeers';
import {ONE_DAY} from '@helpers/date';
import {getMiddleware} from '@helpers/middleware';
import TopbarPlate, {createTopbarPlate} from '@components/chat/topbarPlate';

const AVATAR_SIZE = 40;

export default function createChatRequestsPlate(topbar, chat, managers) {
  let currentPeerId;
  let currentData;
  let titleElement;
  let primaryButton;
  let body;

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

  const update = () => {
    if(!body) return;
    const previousAvatars = body.querySelector('.stacked-avatars');
    previousAvatars?.remove();
    if(currentData) body.prepend(currentData.avatars.container);
    titleElement.compareAndUpdate({args: [currentData?.length || 0]});
    primaryButton.classList.toggle('hide', !currentData);
  };

  const plate = createTopbarPlate({
    modifier: 'requests',
    height: 48,
    onVisibilityChange: () => topbar.setFloating(),
    render: () => {
      body = document.createDocumentFragment();
      titleElement = new I18n.IntlElement({key: 'Chat.Header.RequestToJoin', args: [0]});
      titleElement.element.classList.add('text-overflow-no-wrap');
      primaryButton = TopbarPlate.PrimaryButton({modifier: 'requests', onClick: onOpen, children: titleElement.element});
      body.append(primaryButton, TopbarPlate.CloseButton({modifier: 'requests', onClick: onClose}));
      update();
      return body;
    }
  });

  const unset = (peerId) => {
    currentPeerId = peerId;
    currentData?.avatarsMiddleware.destroy();
    currentData = undefined;
    update();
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
      update();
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
    const painted = fromLocalThenFetch(getCachedFullPeer(peerId), () => getFullPeerAccessor(peerId).request());
    return {cached: painted.cached, result: painted.result.then(apply)};
  };

  return {
    ...plate,
    set,
    unset,
    setPeerId,
    destroy: () => {
      currentData?.avatarsMiddleware.destroy();
      plate.destroy();
    }
  };
}
