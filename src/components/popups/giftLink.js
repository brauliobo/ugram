import {VueRegionMode} from '@/vue';
import GiftLinkPopup from './GiftLinkPopup.vue';
import {createVuePopup} from './vuePopupLifecycle';
import shouldDisplayGiftCodeAsGift from '@helpers/shouldDisplayGiftCodeAsGift';
import rootScope from '@lib/rootScope';
import {toastNew} from '@components/toast';
import PopupPremium from '@components/popups/premium';
import shareUrlToPeers from '@components/popups/shareUrl';
import '@components/popups/boost.scss';
import '@components/popups/boostsViaGifts.scss';
import backend from '@backend';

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
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'gift-link-popup'
    });
    this.popup.addEventListener('closeAfterTimeout', () => this.dispose());
    this.popup.show();
    void this.construct();
  }


  getProps(patch = {}) {
    return {
      checkedGiftCode: this.checkedGiftCode,
      isInChat: this.isInChat,
      slug: this.slug,
      stack: this.stack,
      onApply: () => this.applyGiftCode(),
      onShare: (url) => this.shareGiftLink(url),
      onDispose: () => this.dispose(),
      ...patch
    };
  }

  setProps(patch) {
    this.popup.setLayoutProps(this.getProps(patch));
  }

  async construct() {
    try {
      this.checkedGiftCode ||= await backend.payments.checkGiftCode(this.slug);
      if(shouldDisplayGiftCodeAsGift(this.checkedGiftCode)) {
        this.popup.destroy();
        PopupPremium.show({gift: this.checkedGiftCode, stack: this.stack});
        return;
      }
      this.setProps({loading: false});
    } catch(error) {
      this.setProps({error: error?.message || String(error), loading: false});
    }
  }

  applyGiftCode() {
    return backend.payments.applyGiftCode(this.slug).then(() => {
      toastNew({langPackKey: 'GiftLink.UseSuccess'});
      this.popup.hide();
    });
  }

  shareGiftLink(url) {
    return shareUrlToPeers({
      url,
      openAfter: true,
      toastKey: 'BoostingGiftLinkForwardedTo',
      toastKeyForSelf: 'BoostingGiftLinkForwardedToSavedMsg'
    });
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
    return shareUrlToPeers({
      url,
      openAfter,
      toastKey: 'BoostingGiftLinkForwardedTo',
      toastKeyForSelf: 'BoostingGiftLinkForwardedToSavedMsg'
    });
  }

  static applyGiftCode(slug, button, popup) {
    return backend.payments.applyGiftCode(slug).then(() => {
      popup.hide();
      toastNew({langPackKey: 'GiftLink.UseSuccess'});
    });
  }
}
