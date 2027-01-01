import requireDelivery from '@helpers/requireDelivery';
import {VueRegionMode} from '@/vue';
import {showSharingPicker2Popup} from './pickUser';
import PopupStarGiftValue from './starGiftValue';
import PopupStarGiftWear from './starGiftWear';
import {createStarGiftUpgradePopup} from './starGiftUpgrade';
import {copyTextToClipboard} from '@helpers/clipboard';
import {toastNew} from '@components/toast';
import {createVuePopup} from './vuePopupLifecycle';
import StarGiftInfoPopup from './StarGiftInfoPopup.vue';
import {createStarGiftAuctionPopup} from './starGiftAuction';
import {createStarGiftCraftPopup} from './starGiftCraft';
import backend from '@backend';

export function AttributeValue({name}) {
  const element = document.createElement('span');
  element.className = 'popup-star-gift-info-attribute-value';
  element.textContent = name || '';
  return element;
}

export default class PopupStarGiftInfo {
  constructor(options = {}) {
    this.options = options;
    const gift = options.gift || {};
    const raw = gift.raw;
    const details = backend.model.gift.details(raw);
    const savedDetails = backend.model.gift.savedDetails(gift.saved);
    this.isResale = gift.resellPriceStars !== undefined && gift.ownerId !== backend.session.peekMyId();
    this.canAuction = backend.model.gift.isRegular(raw) && (!!details?.auctionSlug || backend.model.gift.isAuction(raw));
    this.canCraft = backend.model.gift.isUnique(raw) && details?.craftChancePermille !== undefined && !backend.model.gift.isCrafted(raw);
    this.canUpgrade = backend.model.gift.isRegular(raw) && backend.model.gift.canUpgrade(gift.saved) && (gift.ownerId === backend.session.peekMyId() || savedDetails?.prepaidUpgradeHash !== undefined);
    this.layoutProps = {
      ...options,
      title: backend.model.gift.isUnique(raw) ? backend.model.gift.collectibleName(raw) : raw?.title,
      canUpgrade: this.canUpgrade,
      canAuction: this.canAuction,
      canCraft: this.canCraft,
      isResale: this.isResale,
      onUpgrade: () => this.upgrade(),
      onValue: () => this.openValue(),
      onWear: () => this.wear(),
      onShare: () => this.share(),
      onHide: () => this.toggleHidden(),
      onAuction: () => this.openAuction(),
      onCraft: () => this.openCraft()
    };
    this.popup = createVuePopup({
      className: 'popup-star-gift-info',
      closable: true,
      layoutComponent: StarGiftInfoPopup,
      layoutProps: this.layoutProps,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'star-gift-info-popup'
    });
  }

  async show() {
    const gift = this.options.gift;
    let value;
    if(backend.model.gift.isUnique(gift.raw)) {
      value = await backend.payments.getGiftValue(gift.raw.slug).catch(() => undefined);
    }
    this.layoutProps = {
      value,
      ...this.layoutProps,
      onUpgrade: () => this.upgrade(),
      onValue: () => this.openValue(),
      onWear: () => this.wear(),
      onShare: () => this.share(),
      onHide: () => this.toggleHidden(),
      onAuction: () => this.openAuction(),
      onCraft: () => this.openCraft()
    };
    this.popup.setLayoutProps(this.layoutProps);
    this.popup.show();
    return this;
  }

  upgrade() {
    createStarGiftUpgradePopup({
      gift: this.options.gift,
      descriptionForPeerId: this.options.gift.ownerId === backend.session.peekMyId() ? undefined : this.options.gift.ownerId
    });
  }

  openValue() {
    new PopupStarGiftValue({gift: this.options.gift, value: this.layoutProps.value}).show();
  }

  openAuction() {
    const raw = this.options.gift?.raw;
    if(!raw)
      return;
    createStarGiftAuctionPopup({auction: backend.model.gift.details(raw)?.auctionSlug || raw.id});
  }

  openCraft() {
    const raw = this.options.gift?.raw;
    if(!raw)
      return;
    createStarGiftCraftPopup({giftId: backend.model.gift.details(raw)?.giftId || raw.id});
  }

  wear() {
    PopupStarGiftWear.open(this.options.gift, this.options.gift.ownerId);
  }

  async share() {
    const raw = this.options.gift.raw;
    if(!backend.model.gift.isUnique(raw)) return;
    const chosen = await showSharingPicker2Popup().catch(() => undefined);
    if(!chosen) return;
    await requireDelivery(backend.messages.sendText({
      peerId: chosen.peerId,
      threadId: chosen.threadId,
      replyToMonoforumPeerId: chosen.monoforumThreadId,
      text: `https://t.me/nft/${raw.slug}`
    }));
    copyTextToClipboard(`https://t.me/nft/${raw.slug}`);
    toastNew({langPackKey: 'LinkCopied'});
  }

  async toggleHidden() {
    const gift = this.options.gift;
    if(!gift.input || !gift.saved) return;
    await backend.payments.toggleGiftHidden(gift.input, !backend.model.gift.isSavedUnsaved(gift.saved));
    this.popup.hide();
  }

  static open(gift, options = {}) {
    const popup = new PopupStarGiftInfo({...options, gift});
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
