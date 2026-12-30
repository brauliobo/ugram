import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import PaymentShippingMethodsPopup from './PaymentShippingMethodsPopup.vue';
import './payment.scss';

export default class PopupPaymentShippingMethods {
  constructor(paymentForm, requestedInfo, shippingOption) {
    this.popup = createVuePopup({
      className: 'popup-payment popup-payment-shipping-methods',
      closable: true,
      layoutComponent: PaymentShippingMethodsPopup,
      layoutProps: {paymentForm, requestedInfo, shippingOption},
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'payment-shipping-methods-popup'
    });
    this.popup.show();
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
