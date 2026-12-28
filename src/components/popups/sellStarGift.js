import {VueRegionMode} from '@/vue';
import SellStarGiftPopup from '@components/popups/SellStarGiftPopup.vue';
import styles from '@components/popups/sellStarGift.module.scss';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import safeAssign from '@helpers/object/safeAssign';
import rootScope from '@lib/rootScope';

export default class PopupSellStarGift {
  constructor(options = {}) {
    this.finished = false;
    this.destroyed = false;
    safeAssign(this, options);
    this.popup = createVuePopup({
      className: styles.popup,
      closable: true,
      layoutComponent: SellStarGiftPopup,
      layoutProps: {
        gift: this.gift,
        allowUnlist: this.allowUnlist,
        appConfig: {},
        floorPrice: undefined,
        onFinish: (result) => {
          if(this.finished) return;
          this.finished = true;
          this.popup.dispatchEvent('finish', result);
        }
      },
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'sell-star-gift-popup'
    });
    this.popup.addEventListener('close', () => {
      if(!this.finished) {
        this.finished = true;
        this.popup.dispatchEvent('finish', 'cancel');
      }
    });
    void this.construct();
  }

  async construct() {
    const [appConfig, floorPrice] = await Promise.all([
      this.popup.managers.apiManager.getAppConfig(),
      this.popup.managers.appGiftsManager.getFloorPrice(this.gift.raw.title)
    ]);
    if(this.destroyed || this.popup.destroyed) return;
    this.popup.setLayoutProps({
      gift: this.gift,
      allowUnlist: this.allowUnlist,
      appConfig,
      floorPrice,
      onFinish: (result) => {
        if(this.finished) return;
        this.finished = true;
        this.popup.dispatchEvent('finish', result);
      }
    });
    this.popup.show();
  }

  hide() {
    this.popup.hide();
  }

  forceHide() {
    this.popup.forceHide();
  }

  destroy() {
    this.destroyed = true;
    this.popup.destroy();
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  dispatchEvent(...args) {
    return this.popup.dispatchEvent(...args);
  }
}
