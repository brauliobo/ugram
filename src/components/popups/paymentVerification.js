import {VueRegionMode} from '@/vue';
import appImManager from '@lib/appImManager';
import TelegramWebView from '@components/telegramWebView';
import PaymentVerificationPopup from './PaymentVerificationPopup.vue';
import {createVuePopup} from './vuePopupLifecycle';
import './payment.scss';
import './paymentVerification.scss';

export function createVerificationIframe(options) {
  const result = new TelegramWebView({...options, sandbox: 'allow-forms allow-scripts allow-same-origin allow-modals'});
  result.iframe.allow = 'payment';
  result.iframe.classList.add('payment-verification');
  return result;
}

export function verifyPayment(url, openPathAfter) {
  return new Promise((resolve, reject) => {
    const popup = new PopupPaymentVerification(url, openPathAfter);
    popup.addEventListener('finish', resolve);
    popup.addEventListener('close', () => reject(new Error('Payment not finished')));
  });
}

export default class PopupPaymentVerification {
  constructor(url, openPathAfter) {
    this.url = url;
    this.openPathAfter = openPathAfter;
    this.popup = createVuePopup({
      className: 'popup-payment popup-payment-verification',
      closable: true,
      layoutComponent: PaymentVerificationPopup,
      layoutProps: {url, openPathAfter, onComplete: (path) => this.complete(path)},
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'payment-verification-popup'
    });
    this.popup.show();
  }


  complete(path) {
    this.dispatchEvent('finish');
    this.popup.hide();
    if(this.openPathAfter && path) appImManager.openUrl(`https://t.me${path}`);
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  dispatchEvent(...args) {
    return this.popup.dispatchEvent(...args);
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
}
