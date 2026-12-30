import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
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

export default class PopupPaymentVerification {
  constructor(url, openPathAfter) {
    this.url = url;
    this.openPathAfter = openPathAfter;
    this.popup = createVuePopup({
      className: 'popup-payment popup-payment-verification',
      closable: true,
      layoutComponent: PaymentVerificationPopup,
      layoutProps: {url, openPathAfter, onComplete: (path) => this.complete(path)},
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'payment-verification-popup'
    });
    this.popup.show();
  }

  get managers() {
    return this.popup.managers;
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
