import {VueRegionMode} from '@/vue';
import GiftLinkPopup from './GiftLinkPopup.vue';
import {createVuePopup} from './vuePopupLifecycle';
import shouldDisplayGiftCodeAsGift from '@helpers/shouldDisplayGiftCodeAsGift';
import rootScope from '@lib/rootScope';
import {toastNew} from '@components/toast';

export default class PopupGiftLink {
  constructor(slug, stack, checkedGiftCode) {
    this.slug = slug;
    this.stack = stack;
    this.checkedGiftCode = checkedGiftCode;
    this.isInChat = !!checkedGiftCode;
    this.popup = createVuePopup({
      className: 'popup-boosts popup-gift-link',
      closable: true,
      layoutComponent: GiftLinkPopup,
      layoutProps: this.getProps({loading: true}),
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'gift-link-popup'
    });
    this.popup.addEventListener('closeAfterTimeout', () => this.dispose());
    this.popup.show();
    void this.construct();
  }

  get managers() {
    return this.popup.managers;
  }

  getProps(patch = {}) {
    return {
      checkedGiftCode: this.checkedGiftCode,
      isInChat: this.isInChat,
      slug: this.slug,
      stack: this.stack,
      ...patch
    };
  }

  setProps(patch) {
    this.popup.setLayoutProps(this.getProps(patch));
  }

  async construct() {
    try {
      this.checkedGiftCode ||= await this.managers.appPaymentsManager.checkGiftCode(this.slug);
      if(shouldDisplayGiftCodeAsGift(this.checkedGiftCode)) {
        this.popup.destroy();
        const {default: PopupPremium} = await import('@components/popups/premium');
        PopupPremium.show({gift: this.checkedGiftCode, stack: this.stack});
        return;
      }
      this.setProps({loading: false});
    } catch(error) {
      this.setProps({error: error?.message || String(error), loading: false});
    }
  }

  applyGiftCode() {
    return this.managers.appPaymentsManager.applyGiftCode(this.slug).then(() => {
      toastNew({langPackKey: 'GiftLink.UseSuccess'});
      this.popup.hide();
    });
  }

  shareGiftLink(url) {
    return import('@components/popups/shareUrl').then(({default: shareUrlToPeers}) => shareUrlToPeers({
      url,
      openAfter: true,
      toastKey: 'BoostingGiftLinkForwardedTo',
      toastKeyForSelf: 'BoostingGiftLinkForwardedToSavedMsg'
    }));
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  show(...args) {
    this.popup.show(...args);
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

  get destroyed() {
    return this.popup.destroyed;
  }

  dispose() {
    this.checkedGiftCode = undefined;
  }

  static shareGiftLink(url, openAfter) {
    return import('@components/popups/shareUrl').then(({default: shareUrlToPeers}) => shareUrlToPeers({
      url,
      openAfter,
      toastKey: 'BoostingGiftLinkForwardedTo',
      toastKeyForSelf: 'BoostingGiftLinkForwardedToSavedMsg'
    }));
  }

  static applyGiftCode(slug, button, popup) {
    return popup.managers.appPaymentsManager.applyGiftCode(slug).then(() => {
      popup.hide();
      toastNew({langPackKey: 'GiftLink.UseSuccess'});
    });
  }
}
