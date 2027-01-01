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
import {sellGift, buyGift, offerGift} from '@components/popups/giftTrade';
import tsNow from '@helpers/tsNow';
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
    const self = backend.session.peekMyId();
    const owner = details?.ownerPeerId;
    const listed = !!(gift.resellPriceStars || gift.resellPriceTon);
    const trade = backend.supports('payments.gifts') && backend.model.gift.isUnique(raw) && !details.burned;
    const canTransfer = gift.ownerId === self || options.channelCreator;
    const canConvert = backend.supports('payments.gifts') && canTransfer && gift.input && !gift.isConverted &&
      !gift.isUpgraded && backend.model.gift.isRegular(raw) && !savedDetails?.refunded && +savedDetails?.convertStars > 0;
    const finish = () => this.hide();
    this.canAuction = backend.model.gift.isRegular(raw) && (!!details?.auctionSlug || backend.model.gift.isAuction(raw));
    this.canCraft = backend.model.gift.isUnique(raw) && details?.craftChancePermille !== undefined && !backend.model.gift.isCrafted(raw);
    this.canUpgrade = backend.model.gift.isRegular(raw) && backend.model.gift.canUpgrade(gift.saved) && (gift.ownerId === backend.session.peekMyId() || savedDetails?.prepaidUpgradeHash !== undefined);
    this.layoutProps = {
      ...options,
      title: backend.model.gift.isUnique(raw) ? backend.model.gift.collectibleName(raw) : raw?.title,
      canUpgrade: this.canUpgrade,
      canAuction: this.canAuction,
      canCraft: this.canCraft,
      convertUntil: canConvert ? gift.saved.date + backend.session.peekLimits().giftConversionPeriod : undefined,
      listed,
      own: gift.ownerId === self,
      onSell: trade && canTransfer && owner === gift.ownerId && gift.input && !savedDetails?.refunded &&
        !(savedDetails?.canResellAt > tsNow(true)) ? () => sellGift(gift, listed, finish) : undefined,
      onBuy: trade && owner && !canTransfer && listed ? () => buyGift(gift, self, finish) : undefined,
      onOffer: trade && owner?.isUser() && owner !== self && details.offerMinStars >= 0 ?
        () => offerGift(gift, finish) : undefined,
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
    this.layoutProps = {...this.layoutProps, value};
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
