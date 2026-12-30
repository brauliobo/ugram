import {VueRegionMode} from '@/vue';
import {PENDING_PAID_REACTIONS} from '@components/chat/reactions';
import StarReactionPopup from '@components/popups/StarReactionPopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import rootScope from '@lib/rootScope';
import './stars.scss';

export default class PopupStarReaction {
  constructor(peerId, mid, chat) {
    this.peerId = peerId;
    this.mid = mid;
    this.chat = chat;
    this.destroyed = false;
    PENDING_PAID_REACTIONS.forEach((it) => it.abortController.abort());
    this.popup = createVuePopup({
      className: 'popup-stars popup-star-reaction old',
      closable: true,
      layoutComponent: StarReactionPopup,
      layoutProps: {
        peerId,
        mid,
        chat
      },
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'star-reaction-popup'
    });
    void this.construct();
  }

  async construct() {
    const [peerTitleNode, message, privacy] = await Promise.all([
      wrapPeerTitle({peerId: this.peerId, plainText: true}),
      rootScope.managers.appMessagesManager.getMessageByPeer(this.peerId, this.mid),
      rootScope.managers.appReactionsManager.getPaidReactionPrivacy()
    ]);
    if(this.destroyed || this.popup.destroyed) return;
    const peerTitle = typeof peerTitleNode === 'string' ?
      peerTitleNode :
      (peerTitleNode?.textContent || '');
    this.popup.setLayoutProps({
      peerId: this.peerId,
      mid: this.mid,
      chat: this.chat,
      peerTitle,
      message,
      defaultSendAs: privacy
    });
    this.popup.show();
  }

  hide() {
    this.popup.hide();
  }

  forceHide() {
    this.popup.forceHide();
  }

  destroy() {
    this.destroyed = true;
    this.popup.destroy();
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  dispatchEvent(...args) {
    return this.popup.dispatchEvent(...args);
  }
}
