import {VueRegionMode} from '@/vue';
import PopupPayment from '@components/popups/payment';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import StarGiftAuctionPopup from './StarGiftAuctionPopup.vue';
import backend from '@backend';

export default class PopupStarGiftAuction {
  constructor(options = {}) {
    this.options = options;
    this.state = {loading: true, error: undefined, result: undefined};
    this.popup = createVuePopup({
      className: 'popup-star-gift-auction',
      closable: true,
      layoutComponent: StarGiftAuctionPopup,
      layoutProps: this.layoutProps(),
      managers: undefined,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'star-gift-auction-popup'
    });
  }

  layoutProps() {
    return {
      ...this.options,
      ...this.state,
      onBid: (amount, hideName) => this.bid(amount, hideName),
      onReload: () => this.load()
    };
  }

  update(patch) {
    this.state = {...this.state, ...patch};
    this.popup.setLayoutProps(this.layoutProps());
  }

  async load() {
    this.update({error: undefined, loading: true});
    try {
      const result = await backend.payments.getStarGiftAuctionState(this.options.auction, this.state.result?.state?.version || 0);
      this.update({loading: false, result});
      return result;
    } catch(error) {
      this.update({loading: false, error});
      return undefined;
    }
  }

  async bid(amount, hideName) {
    const result = this.state.result;
    const gift = result?.gift?.raw || result?.gift;
    if(!gift?.id || !amount || Number(amount) <= 0)
      return;
    const invoice = {
      _: 'inputInvoiceStarGiftAuctionBid',
      pFlags: {
        hide_name: hideName || undefined,
        update_bid: result.user_state?.bid_amount !== undefined || undefined
      },
      gift_id: gift.id,
      bid_amount: String(amount)
    };
    const payment = await PopupPayment.create({inputInvoice: invoice, noShowIfStars: true, purpose: 'stargiftAuction'});
    payment.addEventListener('finish', (status) => {
      if(status === 'paid' || status === 'pending')
        void this.load();
    });
  }

  async show() {
    this.popup.show();
    await this.load();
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

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }
}

export function createStarGiftAuctionPopup(options) {
  const popup = new PopupStarGiftAuction(options);
  void popup.show();
  return popup;
}
