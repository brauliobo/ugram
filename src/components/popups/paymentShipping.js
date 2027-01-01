import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import PaymentShippingPopup from './PaymentShippingPopup.vue';
import './payment.scss';
import backend from '@backend';

export default class PopupPaymentShipping {
  constructor(paymentForm, inputInvoice, focus, savedInfo) {
    this.inputInvoice = inputInvoice;
    this.popup = createVuePopup({
      className: 'popup-payment popup-payment-shipping',
      closable: true,
      layoutComponent: PaymentShippingPopup,
      layoutProps: {
        focus,
        inputInvoice,
        paymentForm,
        savedInfo,
        onSubmit: (data) => this.submit(data)
      },
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'payment-shipping-popup'
    });
    this.popup.show();
  }

  async submit(data) {
    const requestedInfo = await backend.payments.validateRequestedInfo({invoice: this.inputInvoice, info: data, save: data.save});
    this.popup.dispatchEvent('finish', {shippingAddress: data, requestedInfo});
    this.popup.hide();
    return requestedInfo;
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
}
