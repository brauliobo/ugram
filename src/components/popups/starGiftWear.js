import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import PopupPremium from '@components/popups/premium';
import PopupBoost from './boost';
import {createVuePopup} from './vuePopupLifecycle';
import StarGiftWearPopup from './StarGiftWearPopup.vue';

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
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'star-gift-wear-popup'
    });
  }

  async show() {
    if(!rootScope.premium) {
      new PopupPremium().show();
      return false;
    }
    const peer = await this.popup.managers.appPeersManager.getPeer(this.options.peerId || rootScope.myId);
    this.popup.setLayoutProps({
      ...this.options,
      peerName: peer?.first_name || peer?.title || '',
      onSubmit: () => this.submit()
    });
    this.popup.show();
    return true;
  }

  async submit() {
    const peerId = this.options.peerId || rootScope.myId;
    const emojiStatus = {
      _: 'inputEmojiStatusCollectible',
      collectible_id: this.options.gift.raw.id
    };
    try {
      if(peerId === rootScope.myId) {
        await this.popup.managers.appUsersManager.updateEmojiStatus(emojiStatus);
      } else {
        const updates = await this.popup.managers.apiManager.invokeApiSingleProcess({
          method: 'channels.updateEmojiStatus',
          params: {
            channel: await this.popup.managers.appChatsManager.getChannelInput(peerId.toChatId()),
            emoji_status: emojiStatus
          }
        });
        this.popup.managers.apiUpdatesManager.processUpdateMessage(updates);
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
