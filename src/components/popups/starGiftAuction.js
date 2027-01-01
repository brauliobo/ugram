import {VueRegionMode} from '@/vue';
import {payForGift} from '@components/stargifts/payForGift';
import {createVuePopup} from './vuePopupLifecycle';
import StarGiftAuctionPopup from './StarGiftAuctionPopup.vue';
import backend from '@backend';
import {InvoiceKind} from '@backend/model';

export default class PopupStarGiftAuction {
  constructor(options = {}) {
    this.options = options;
    this.state = {loading: true, error: undefined, result: undefined};
    this.popup = createVuePopup({
      className: 'popup-star-gift-auction',
      closable: true,
      layoutComponent: StarGiftAuctionPopup,
      layoutProps: this.layoutProps(),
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
      const result = await backend.payments.getStarGiftAuctionState(this.options.auction);
      this.update({loading: false, result});
      return result;
    } catch(error) {
      this.update({loading: false, error});
      return undefined;
    }
  }

  async bid(amount, hideName) {
    const details = backend.model.gift.auctionStateDetails(this.state.result);
    const gift = details?.gift?.raw || details?.gift;
    if(!gift?.id || !amount || Number(amount) <= 0)
      return;
    const invoice = backend.model.input.invoice({
      kind: InvoiceKind.STAR_GIFT_AUCTION_BID,
      hideName,
      updateBid: details.userState?.bidAmount !== undefined,
      giftId: gift.id,
      bidAmount: String(amount)
    });
    await payForGift(invoice, amount);
    await this.load();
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

export function createStarGiftAuctionPopup(raw) {
  const auction = {slug: backend.model.gift.details(raw).auctionSlug, giftId: raw.id};
  const popup = new PopupStarGiftAuction({auction});
  void popup.show();
  return popup;
}
