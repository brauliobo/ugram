import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import PaymentCardConfirmationPopup from './PaymentCardConfirmationPopup.vue';
import './payment.scss';

export default class PopupPaymentCardConfirmation {
  constructor(card, passwordState) {
    this.popup = createVuePopup({
      className: 'popup-payment popup-payment-card-confirmation',
      closable: true,
      layoutComponent: PaymentCardConfirmationPopup,
      layoutProps: {
        card,
        passwordState,
        onSubmit: (password) => this.submit(password)
      },
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'payment-card-confirmation-popup'
    });
    this.popup.show();
  }

  async submit(password) {
    const {passwordState} = this.popup.getSnapshot().layoutProps;
    const inputCheckPassword = await this.popup.managers.passwordManager.getInputCheckPassword(password, passwordState);
    const tmpPassword = await this.popup.managers.passwordManager.getTmpPassword(inputCheckPassword, 60);
    this.popup.dispatchEvent('finish', tmpPassword);
    this.popup.hide();
    return tmpPassword;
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
