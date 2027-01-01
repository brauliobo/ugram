import bigInt from 'big-integer';
import {VueRegionMode} from '@/vue';
import {createVuePopup} from './vuePopupLifecycle';
import StarsPayPopup from './StarsPayPopup.vue';
import './stars.scss';
import {completePayment} from '@components/popups/completePayment';
import backend from '@backend';
import {BackendErrorKind, PaymentReceiptKind} from '@backend/model';

export default class PopupStarsPay {
  constructor(options = {}) {
    this.options = options;
    Object.assign(this, options);
    this.result = 'cancelled';
    this.popup = createVuePopup({
      className: 'popup-stars popup-stars-pay',
      closable: true,
      layoutComponent: StarsPayPopup,
      layoutProps: {
        ...options,
        onConfirm: () => this.confirm()
      },
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'stars-pay-popup'
    });
  }


  get form() {
    return this.paymentForm || this.transaction;
  }

  setPaymentForm(paymentForm) {
    this.paymentForm = paymentForm;
    this.isReceipt = !!this.transaction || backend.model.payment.receiptKind(paymentForm) === PaymentReceiptKind.STARS;
    this.isOutGift = !!this.transaction && !this.transaction.id;
    this.price = paymentForm?.invoice?.prices.reduce((sum, price) => sum + Number(price.amount), 0) ??
      (this.chatInvite && backend.model.chatInvite.linkDetails(this.chatInvite)?.subscription?.amount);
    this.popup.setLayoutProps({
      ...this.options,
      price: this.price,
      isOutGift: this.isOutGift,
      isReceipt: this.isReceipt,
      onConfirm: () => this.confirm(),
      paymentForm,
      transaction: this.transaction,
      subscription: this.subscription,
      chatInvite: this.chatInvite
    });
    if(this.options.noShowIfStars && this.result === 'cancelled') void this.confirm();
    else this.popup.show();
  }

  async confirm() {
    if(this.result === 'pending' || this.result === 'paid') return;
    const {paymentForm, subscription} = this;
    if(this.isReceipt || (!paymentForm && !this.chatInvite && !this.subscription)) {
      this.hide();
      return;
    }
    const isTon = paymentForm?.invoice?.currency === backend.constants.cryptoCurrency;
    this.result = 'pending';
    try {
      if(this.subscription) {
        const changed = subscription.canRejoin ?
          await backend.payments.fulfillStarsSubscription(subscription.id) :
          await backend.payments.changeStarsSubscription(subscription.id, !subscription.canceled);
        if(!changed) throw new Error('Subscription declined');
      } else {
        const balance = await (isTon ? backend.payments.getStarsStatusTon() : backend.payments.getStarsStatus());
        if(bigInt(balance.balance.amount).lt(this.price)) throw new Error('Insufficient balance');
        const formId = backend.model.payment.formDetails(paymentForm)?.formId || backend.model.chatInvite.subscriptionFormId(this.chatInvite);
        const result = await backend.payments.sendStarsForm(this.inputInvoice, formId);
        await completePayment(result, true);
      }
      this.result = 'paid';
      this.hide();
    } catch(error) {
      this.result = 'failed';
      if(backend.model.error.kind(error) === BackendErrorKind.CHECKOUT_EXPIRED) {
        await this.reloadForm();
      }
      this.popup.setLayoutProps({failed: true});
      if(this.options.noShowIfStars && backend.model.error.kind(error) !== BackendErrorKind.CHECKOUT_EXPIRED) this.popup.show();
    }
  }

  async reloadForm() {
    if(!this.paymentForm) return;
    this.setPaymentForm(await backend.payments.getPaymentForm(this.inputInvoice));
  }

  hide() {
    this.popup.dispatchEvent('finish', this.result);
    this.popup.hide();
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  dispatchEvent(...args) {
    return this.popup.dispatchEvent(...args);
  }

  forceHide() {
    this.popup.forceHide();
  }

  destroy() {
    this.popup.destroy();
  }
}
