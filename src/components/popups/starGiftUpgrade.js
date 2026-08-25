import {VueRegionMode} from '@/vue';
import PopupPayment from '@components/popups/payment';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import StarGiftUpgradePopup from './StarGiftUpgradePopup.vue';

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
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'star-gift-upgrade-popup'
    });
  }

  async show() {
    try {
      const [preview, peer] = await Promise.all([
        this.popup.managers.appGiftsManager.getUpgradePreview(this.options.gift.raw.id),
        this.options.descriptionForPeerId ? this.popup.managers.appPeersManager.getPeer(this.options.descriptionForPeerId) : undefined
      ]);
      this.preview = preview;
      this.freeUpgrade = !!this.options.gift.isUpgradedBySender;
      this.canPrepay = this.options.gift.saved?.prepaid_upgrade_hash !== undefined;
      this.popup.setLayoutProps({
        ...this.options,
        loading: false,
        preview,
        freeUpgrade: this.freeUpgrade,
        canPrepay: this.canPrepay,
        onKeepInfo: (value) => this.keepInfo = value,
        peerName: peer?.first_name || peer?.title || '',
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
      await this.popup.managers.appGiftsManager.upgradeStarGift(gift.input, keepInfo);
      this.popup.hide();
      return;
    }
    const inputInvoice = this.options.descriptionForPeerId ? {
      _: 'inputInvoiceStarGiftPrepaidUpgrade',
      hash: gift.saved?.prepaid_upgrade_hash,
      peer: await this.popup.managers.appPeersManager.getInputPeerById(this.options.descriptionForPeerId)
    } : {
      _: 'inputInvoiceStarGiftUpgrade',
      stargift: gift.input,
      pFlags: {keep_original_details: keepInfo || undefined}
    };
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
