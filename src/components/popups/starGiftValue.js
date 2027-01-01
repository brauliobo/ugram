import {VueRegionMode} from '@/vue';
import {createVuePopup} from './vuePopupLifecycle';
import StarGiftValuePopup from './StarGiftValuePopup.vue';
import PopupElement from '@components/popups';
import PopupSendGift from '@components/popups/sendGift';
import backend from '@backend';

export default class PopupStarGiftValue {
  constructor(options = {}) {
    this.options = options;
    this.popup = createVuePopup({
      className: 'popup-star-gift-value',
      closable: true,
      layoutComponent: StarGiftValuePopup,
      layoutProps: options,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'star-gift-value-popup'
    });
  }


  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  show(...args) {
    this.popup.show(...args);
    return this;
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

  get destroyed() {
    return this.popup.destroyed;
  }

  openTelegramResale() {
    PopupElement.createPopup(PopupSendGift, {
      peerId: backend.session.peekMyId(),
      resaleParams: {giftId: backend.model.gift.details(this.options.gift?.raw)?.giftId}
    });
  }
}
