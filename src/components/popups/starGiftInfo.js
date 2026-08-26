import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {showSharingPicker2Popup} from './pickUser';
import PopupStarGiftValue from './starGiftValue';
import PopupStarGiftWear from './starGiftWear';
import {createStarGiftUpgradePopup} from './starGiftUpgrade';
import {copyTextToClipboard} from '@helpers/clipboard';
import {toastNew} from '@components/toast';
import {getCollectibleName} from '@appManagers/utils/gifts/getCollectibleName';
import {createVuePopup} from './vuePopupLifecycle';
import StarGiftInfoPopup from './StarGiftInfoPopup.vue';
import {createStarGiftAuctionPopup} from './starGiftAuction';
import {createStarGiftCraftPopup} from './starGiftCraft';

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
    const raw = gift.raw || {};
    this.isResale = gift.resellPriceStars !== undefined && gift.ownerId !== rootScope.myId;
    this.canAuction = raw._ === 'starGift' && (!!raw.auction_slug || !!raw.pFlags?.auction);
    this.canCraft = raw._ === 'starGiftUnique' && raw.craft_chance_permille !== undefined && !raw.pFlags?.crafted;
    this.canUpgrade = raw._ === 'starGift' && !!gift.saved?.pFlags?.can_upgrade && (gift.ownerId === rootScope.myId || gift.saved?.prepaid_upgrade_hash !== undefined);
    this.layoutProps = {
      ...options,
      title: raw._ === 'starGiftUnique' ? getCollectibleName(raw) : raw.title,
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
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'star-gift-info-popup'
    });
  }

  async show() {
    const gift = this.options.gift;
    let value;
    if(gift.raw?._ === 'starGiftUnique') {
      value = await this.popup.managers.appGiftsManager.getGiftValue(gift.raw.slug).catch(() => undefined);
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
      descriptionForPeerId: this.options.gift.ownerId === rootScope.myId ? undefined : this.options.gift.ownerId
    });
  }

  openValue() {
    new PopupStarGiftValue({gift: this.options.gift, value: this.layoutProps.value}).show();
  }

  openAuction() {
    const raw = this.options.gift?.raw;
    if(!raw)
      return;
    createStarGiftAuctionPopup({auction: raw.auction_slug || raw.id});
  }

  openCraft() {
    const raw = this.options.gift?.raw;
    if(!raw)
      return;
    createStarGiftCraftPopup({giftId: raw.gift_id || raw.id});
  }

  wear() {
    PopupStarGiftWear.open(this.options.gift, this.options.gift.ownerId);
  }

  async share() {
    const raw = this.options.gift.raw;
    if(raw._ !== 'starGiftUnique') return;
    const chosen = await showSharingPicker2Popup().catch(() => undefined);
    if(!chosen) return;
    await this.popup.managers.appMessagesManager.sendText({
      peerId: chosen.peerId,
      threadId: chosen.threadId,
      replyToMonoforumPeerId: chosen.monoforumThreadId,
      text: `https://t.me/nft/${raw.slug}`
    });
    copyTextToClipboard(`https://t.me/nft/${raw.slug}`);
    toastNew({langPackKey: 'LinkCopied'});
  }

  async toggleHidden() {
    const gift = this.options.gift;
    if(!gift.input || !gift.saved) return;
    await this.popup.managers.appGiftsManager.toggleGiftHidden(gift.input, !gift.saved.pFlags.unsaved);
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
