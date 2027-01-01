import {VueRegionMode} from '@/vue';
import PopupPayment from '@components/popups/payment';
import {createVuePopup} from './vuePopupLifecycle';
import SendGiftPopup from './SendGiftPopup.vue';
import backend from '@backend';
import {InvoiceKind, StorePaymentKind} from '@backend/model';

function asTextWithEntities(text) {
  return text ? backend.model.input.textWithEntities(text, []) : undefined;
}

function isBirthdayNearby(birthday) {
  if(!birthday) return false;
  const now = new Date();
  return [-1, 0, 1].some((offset) => {
    const date = new Date(now);
    date.setDate(date.getDate() + offset);
    return birthday.day === date.getDate() && birthday.month === date.getMonth() + 1;
  });
}

function prioritizeBirthdayGifts(gifts) {
  return gifts.slice().sort((a, b) => {
    const isBirthdayGift = (gift) => (
      backend.model.gift.isRegular(gift.raw) &&
      !gift.isResale &&
      backend.model.gift.isBirthday(gift.raw)
    );
    return Number(isBirthdayGift(b)) - Number(isBirthdayGift(a));
  });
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
        myId: backend.session.peekMyId(),
        onSubmit: (payload) => this.submit(payload),
        premiumOptions: []
      },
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
      const isOtherUser = !!peerId?.isUser?.() && peerId !== backend.session.peekMyId();
      const [premiumOptions, rawGiftOptions, peer, userFull] = await Promise.all([
        isOtherUser ? backend.payments.getPremiumGiftOptions() : [],
        backend.payments.getStarGiftOptions(),
        peerId ? backend.peers.getPeer(peerId) : undefined,
        isOtherUser ? backend.profile.getFull({peerId}).catch(() => undefined) : undefined
      ]);
      const disallowedGifts = backend.model.peer.disallowedGifts(userFull);
      const filteredGifts = disallowedGifts ?
        rawGiftOptions.filter((gift) => backend.model.gift.sendPolicy(gift, disallowedGifts).allowed) :
        rawGiftOptions;
      const birthday = this.options.birthday || userFull?.birthday;
      const giftOptions = isBirthdayNearby(birthday) ?
        prioritizeBirthdayGifts(filteredGifts) :
        filteredGifts;
      this.popup.setLayoutProps({
        ...this.options,
        disallowedGifts,
        giftOptions,
        loading: false,
        myId: backend.session.peekMyId(),
        onSubmit: (payload) => this.submit(payload),
        peerName: backend.model.peer.firstName(peer) || backend.model.peer.title(peer) || '',
        premiumOptions: premiumOptions || []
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
      const peer = await backend.peers.resolvePeerRef(peerId);
      inputInvoice = backend.model.input.invoice({
        kind: InvoiceKind.STAR_GIFT,
        hideName: anonymous,
        includeUpgrade: withUpgrade,
        message: text,
        peer,
        giftId: gift.raw.id
      });
    } else {
      const inputUser = await backend.users.resolveUserRef(peerId.toUserId());
      if(payWithStars) {
        inputInvoice = backend.model.input.invoice({
          kind: InvoiceKind.PREMIUM_GIFT_STARS,
          user: inputUser,
          months: gift.months,
          message: text
        });
      } else {
        inputInvoice = backend.model.input.invoice({
          kind: InvoiceKind.PREMIUM_GIFT_CODE,
          purpose: backend.model.input.storePayment({
            kind: StorePaymentKind.PREMIUM_GIFT_CODE,
            users: [inputUser],
            currency: gift.currency,
            amount: gift.price,
            message: text
          }),
          option: gift.raw
        });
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
