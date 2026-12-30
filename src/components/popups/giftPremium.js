import {VueRegionMode} from '@/vue';
import PopupPayment from '@components/popups/payment';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import GiftPremiumPopup from './GiftPremiumPopup.vue';
import '@components/popups/giftPremium.scss';

export default class PopupGiftPremium {
  constructor(peerId, giftOptions) {
    this.peerId = peerId;
    this.giftOptions = giftOptions;
    this.popup = createVuePopup({
      className: 'popup-gift-premium',
      closable: true,
      layoutComponent: GiftPremiumPopup,
      layoutProps: {
        giftOptions,
        peerId,
        onGift: (option) => this.gift(option)
      },
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'gift-premium-popup'
    });
    this.popup.show();
  }

  async gift(option) {
    const inputInvoice = {
      _: 'inputInvoicePremiumGiftCode',
      option,
      purpose: {
        _: 'inputStorePaymentPremiumGiftCode',
        amount: option.amount,
        currency: option.currency,
        users: [await this.popup.managers.appUsersManager.getUserInput(this.peerId.toUserId())]
      }
    };
    await PopupPayment.create({inputInvoice});
    this.popup.hide();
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
