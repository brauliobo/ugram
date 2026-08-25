import rootScope from '@lib/rootScope';
import {PaymentCheckoutController} from './paymentCheckoutController';
import {getCardDetailsInfo, getPaymentBrandIconPath} from './paymentCheckoutModel';

export default class PopupPayment {
  constructor(options = {}) {
    this.controller = new PaymentCheckoutController({...options, managers: options.managers || rootScope.managers});
  }

  setPaymentForm(paymentForm) {
    this.paymentForm = paymentForm;
    return this.controller.setPaymentForm(paymentForm);
  }

  addEventListener(...args) { return this.controller.addEventListener(...args); }
  dispatchEvent(...args) { return this.controller.dispatchEvent(...args); }
  show(...args) { this.controller.show(...args); return this; }
  hide(...args) { return this.controller.hide(...args); }
  forceHide(...args) { return this.controller.forceHide(...args); }

  static createRow(options) {
    return {container: options, title: options.title, subtitle: options.subtitle, media: options.media};
  }

  static getCardDetailsInfo(card) { return getCardDetailsInfo(card); }
}

export {getPaymentBrandIconPath};
