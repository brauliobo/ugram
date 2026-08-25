import {VueRegionMode} from '@/vue';
import deferredPromise from '@helpers/cancellablePromise';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import PaymentMethodsPopup from './PaymentMethodsPopup.vue';

export default class PopupPaymentMethods {
  constructor(paymentForm, user, savedCard) {
    this.paymentForm = paymentForm;
    this.user = user;
    this.savedCard = savedCard;
    this.promise = deferredPromise();
    this.popup = createVuePopup({
      className: 'popup-payment popup-payment-methods',
      closable: true,
      layoutComponent: PaymentMethodsPopup,
      layoutProps: {
        paymentForm,
        savedCard,
        onSelect: (method) => this.select(method)
      },
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'payment-methods-popup'
    });
    this.popup.addEventListener('closeAfterTimeout', () => this.promise.reject());
    this.popup.show();
  }

  waitForMethodPopup() {
    return this.promise;
  }

  async select(method) {
    this.popup.hide();
    const {default: PopupElement} = await import('@components/popups/indexTsx');
    const {default: PopupPaymentCard} = await import('@components/popups/paymentCard');
    const popup = PopupElement.createPopup(PopupPaymentCard, this.paymentForm, this.user, undefined, method);
    this.promise.resolve(popup);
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
