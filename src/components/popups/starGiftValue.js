import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import StarGiftValuePopup from './StarGiftValuePopup.vue';

export default class PopupStarGiftValue {
  constructor(options = {}) {
    this.options = options;
    this.popup = createVuePopup({
      className: 'popup-star-gift-value',
      closable: true,
      layoutComponent: StarGiftValuePopup,
      layoutProps: options,
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'star-gift-value-popup'
    });
  }

  get managers() {
    return this.popup.managers;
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
    return import('@components/popups/indexTsx').then(({default: PopupElement}) =>
      import('@components/popups/sendGift').then(({default: PopupSendGift}) => {
        PopupElement.createPopup(PopupSendGift, {
          peerId: rootScope.myId,
          resaleParams: {giftId: this.options.gift?.raw?.gift_id}
        });
      })
    );
  }
}
