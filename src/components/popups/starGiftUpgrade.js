import {VueRegionMode} from '@/vue';
import PopupPayment from '@components/popups/payment';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import StarGiftUpgradePopup from './StarGiftUpgradePopup.vue';
import backend from '@backend';
import {InvoiceKind} from '@backend/model';

export default class PopupStarGiftUpgrade {
  constructor(options = {}) {
    this.options = options;
    this.popup = createVuePopup({
      className: 'popup-star-gift-upgrade',
      closable: true,
      layoutComponent: StarGiftUpgradePopup,
      layoutProps: {
        ...options,
        loading: true,
        onKeepInfo: (value) => this.keepInfo = value,
        onSubmit: () => this.upgrade(),
        onPriceDetails: () => this.openPriceDetails()
      },
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'star-gift-upgrade-popup'
    });
  }

  async show() {
    try {
      const [preview, peer] = await Promise.all([
        backend.payments.getUpgradePreview(this.options.gift.raw.id),
        this.options.descriptionForPeerId ? backend.peers.getPeer(this.options.descriptionForPeerId) : undefined
      ]);
      this.preview = preview;
      this.freeUpgrade = !!this.options.gift.isUpgradedBySender;
      this.canPrepay = backend.model.gift.savedDetails(this.options.gift.saved)?.prepaidUpgradeHash !== undefined;
      this.popup.setLayoutProps({
        ...this.options,
        loading: false,
        preview,
        freeUpgrade: this.freeUpgrade,
        canPrepay: this.canPrepay,
        onKeepInfo: (value) => this.keepInfo = value,
        peerName: backend.model.peer.firstName(peer) || backend.model.peer.title(peer) || '',
        onSubmit: () => this.upgrade(),
        onPriceDetails: () => this.openPriceDetails()
      });
      this.popup.show();
      return this;
    } catch(error) {
      this.popup.setError(error);
      this.popup.show();
      return this;
    }
  }

  async upgrade() {
    const gift = this.options.gift;
    const keepInfo = this.keepInfo !== false;
    if(this.options.descriptionForPeerId && !this.canPrepay) {
      this.popup.hide();
      return;
    }
    if(this.freeUpgrade) {
      await backend.payments.upgradeStarGift(gift.input, keepInfo);
      this.popup.hide();
      return;
    }
    const inputInvoice = this.options.descriptionForPeerId ? backend.model.input.invoice({
      kind: InvoiceKind.STAR_GIFT_PREPAID_UPGRADE,
      hash: backend.model.gift.savedDetails(gift.saved)?.prepaidUpgradeHash,
      peer: await backend.peers.resolvePeerRef(this.options.descriptionForPeerId)
    }) : backend.model.input.invoice({
      kind: InvoiceKind.STAR_GIFT_UPGRADE,
      savedGiftInput: gift.input,
      keepOriginalDetails: keepInfo
    });
    const payment = await PopupPayment.create({inputInvoice, noShowIfStars: true});
    payment.addEventListener('finish', (result) => {
      if(result === 'paid' || result === 'pending') this.popup.hide();
    });
  }

  openPriceDetails() {
    if(this.preview) {
      import('./starGiftUpgradePrice.js').then(({createStarGiftUpgradePricePopup}) => {
        createStarGiftUpgradePricePopup({preview: this.preview});
      });
    }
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

export function createStarGiftUpgradePopup(options) {
  const popup = new PopupStarGiftUpgrade(options);
  void popup.show();
  return popup;
}
