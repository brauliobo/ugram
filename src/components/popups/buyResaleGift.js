import {VueRegionMode} from '@/vue';
import BuyResaleGiftPopup from '@components/popups/BuyResaleGiftPopup.vue';
import styles from '@components/popups/buyResaleGift.module.scss';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import safeAssign from '@helpers/object/safeAssign';
import rootScope from '@lib/rootScope';

export default class PopupBuyResaleGift {
  constructor(options = {}) {
    this.finished = false;
    safeAssign(this, options);
    this.popup = createVuePopup({
      className: styles.popup,
      closable: false,
      layoutComponent: BuyResaleGiftPopup,
      layoutProps: {
        gift: this.gift,
        recipientId: this.recipientId,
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
      testId: 'buy-resale-gift-popup'
    });
    this.popup.addEventListener('close', () => {
      if(!this.finished) {
        this.finished = true;
        this.popup.dispatchEvent('finish', false);
      }
    });
  }

  show() {
    this.popup.show();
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

  dispatchEvent(...args) {
    return this.popup.dispatchEvent(...args);
  }
}
