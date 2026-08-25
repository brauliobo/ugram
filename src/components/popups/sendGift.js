import {VueRegionMode} from '@/vue';
import PopupPayment from '@components/popups/payment';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import SendGiftPopup from './SendGiftPopup.vue';

function asTextWithEntities(text) {
  return text ? {_: 'textWithEntities', text, entities: []} : undefined;
}

export default class PopupSendGift {
  constructor(options = {}) {
    this.options = options;
    this.popup = createVuePopup({
      className: 'popup-send-gift',
      closable: true,
      layoutComponent: SendGiftPopup,
      layoutProps: {
        ...options,
        giftOptions: [],
        loading: true,
        myId: rootScope.myId,
        onSubmit: (payload) => this.submit(payload)
      },
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'send-gift-popup'
    });
    this.popup.show();
    void this.load();
  }

  async load() {
    try {
      const peerId = this.options.peerId;
      const [premiumOptions, giftOptions, peer] = await Promise.all([
        peerId?.isUser() && peerId !== rootScope.myId ? this.popup.managers.appGiftsManager.getPremiumGiftOptions() : [],
        this.popup.managers.appGiftsManager.getStarGiftOptions(),
        this.popup.managers.appPeersManager.getPeer(peerId)
      ]);
      this.popup.setLayoutProps({
        ...this.options,
        giftOptions,
        loading: false,
        myId: rootScope.myId,
        onSubmit: (payload) => this.submit(payload),
        peerName: peer?.first_name || peer?.title || ''
      });
    } catch(error) {
      this.popup.setError(error);
    }
  }

  async submit({gift, message, anonymous, payWithStars, withUpgrade}) {
    const peerId = this.options.peerId;
    const text = asTextWithEntities(message);
    let inputInvoice;
    if(gift.type === 'stargift') {
      const peer = await this.popup.managers.appPeersManager.getInputPeerById(peerId);
      inputInvoice = {
        _: 'inputInvoiceStarGift',
        pFlags: {
          hide_name: anonymous || undefined,
          include_upgrade: withUpgrade || undefined
        },
        message: text,
        peer,
        gift_id: gift.raw.id
      };
    } else {
      const inputUser = await this.popup.managers.appUsersManager.getUserInput(peerId.toUserId());
      if(payWithStars) {
        inputInvoice = {
          _: 'inputInvoicePremiumGiftStars',
          user_id: inputUser,
          months: gift.months,
          message: text
        };
      } else {
        inputInvoice = {
          _: 'inputInvoicePremiumGiftCode',
          purpose: {
            _: 'inputStorePaymentPremiumGiftCode',
            users: [inputUser],
            currency: gift.currency,
            amount: gift.price,
            message: text
          },
          option: gift.raw
        };
      }
    }
    const payment = await PopupPayment.create({
      inputInvoice,
      noShowIfStars: true,
      purpose: gift.type === 'stargift' ? 'stargift' : undefined
    });
    payment.addEventListener('finish', (result) => {
      if(result === 'paid' || result === 'pending') this.popup.hide();
    });
    return payment;
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  dispatchEvent(...args) {
    return this.popup.dispatchEvent(...args);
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
