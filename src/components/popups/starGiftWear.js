import {VueRegionMode} from '@/vue';
import PopupPremium from '@components/popups/premium';
import PopupBoost from './boost';
import {createVuePopup} from './vuePopupLifecycle';
import StarGiftWearPopup from './StarGiftWearPopup.vue';
import backend from '@backend';

export default class PopupStarGiftWear {
  constructor(options = {}) {
    this.options = options;
    this.popup = createVuePopup({
      className: 'popup-star-gift-wear',
      closable: true,
      layoutComponent: StarGiftWearPopup,
      layoutProps: {
        ...options,
        peerName: '',
        onSubmit: () => this.submit()
      },
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'star-gift-wear-popup'
    });
  }

  async show() {
    if(!backend.session.peekPremium()) {
      new PopupPremium().show();
      return false;
    }
    const peer = await backend.peers.getPeer(this.options.peerId || backend.session.peekMyId());
    this.popup.setLayoutProps({
      ...this.options,
      peerName: backend.model.peer.firstName(peer) || backend.model.peer.title(peer) || '',
      onSubmit: () => this.submit()
    });
    this.popup.show();
    return true;
  }

  async submit() {
    const peerId = this.options.peerId || backend.session.peekMyId();
    const emojiStatus = backend.model.input.emojiStatusCollectible(this.options.gift.raw);
    try {
      if(peerId === backend.session.peekMyId()) {
        await backend.users.updateEmojiStatus(emojiStatus);
      } else {
        await backend.chats.updateEmojiStatus(peerId.toChatId(), emojiStatus);
      }
      this.popup.hide();
    } catch(error) {
      if(error?.type === 'BOOSTS_REQUIRED') {
        new PopupBoost(peerId).show();
        return;
      }
      this.popup.setError(error);
    }
  }

  static open(gift, peerId) {
    const popup = new PopupStarGiftWear({gift, peerId});
    void popup.show();
    return popup;
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  hide() {
    this.popup.hide();
  }

  forceHide() {
    this.popup.forceHide();
  }

  destroy() {
    this.popup.destroy();
  }
}
