import bigInt from 'big-integer';
import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import makeError from '@helpers/makeError';
import {createVuePopup} from './vuePopupLifecycle';
import StarsPayPopup from './StarsPayPopup.vue';
import './stars.scss';
import backend from '@backend';
import {PaymentReceiptKind} from '@backend/model';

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
    this.popup.setLayoutProps({
      ...this.options,
      isOutGift: this.isOutGift,
      isReceipt: this.isReceipt,
      onConfirm: () => this.confirm(),
      paymentForm,
      transaction: this.transaction,
      subscription: this.subscription,
      chatInvite: this.chatInvite
    });
    if(this.options.noShowIfStars) void this.confirm();
    else this.popup.show();
  }

  async confirm() {
    const {paymentForm} = this;
    if(this.isReceipt || (!paymentForm && !this.chatInvite && !this.subscription)) {
      this.hide();
      return;
    }
    const isTon = paymentForm?.invoice?.currency === backend.constants.cryptoCurrency;
    const subscriptionPricing = this.chatInvite ? backend.model.chatInvite.linkDetails(this.chatInvite)?.subscription : undefined;
    const itemPrice = paymentForm ? +paymentForm.invoice.prices[0].amount :
      subscriptionPricing ? +subscriptionPricing.amount : +this.subscription.pricing.amount;
    this.result = 'pending';
    try {
      if(this.subscription) {
        await backend.payments.changeStarsSubscription(this.subscription.id, !backend.model.payment.isSubscriptionCanceled(this.subscription));
      } else {
        const balance = await (isTon ? backend.payments.getStarsStatusTon() : backend.payments.getStarsStatus());
        if(bigInt(balance.balance.amount).lt(itemPrice)) throw makeError('BALANCE_TOO_LOW');
        await backend.payments.sendStarsForm(this.inputInvoice, backend.model.payment.formDetails(paymentForm)?.formId || backend.model.chatInvite.subscriptionFormId(this.chatInvite));
      }
      this.result = 'paid';
      this.hide();
    } catch(error) {
      this.result = 'failed';
      if(error?.type === 'FORM_EXPIRED') {
        await this.reloadForm();
        this.result = 'pending';
      }
      this.popup.setError(error);
      throw error;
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
