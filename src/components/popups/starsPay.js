import bigInt from 'big-integer';
import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {TON_CURRENCY} from '@appManagers/constants';
import makeError from '@helpers/makeError';
import {createVuePopup} from './vuePopupLifecycle';
import StarsPayPopup from './StarsPayPopup.vue';
import './stars.scss';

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
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'stars-pay-popup'
    });
  }

  get managers() {
    return this.popup.managers;
  }

  get form() {
    return this.paymentForm || this.transaction;
  }

  setPaymentForm(paymentForm) {
    this.paymentForm = paymentForm;
    this.isReceipt = !!this.transaction || paymentForm?._ === 'payments.paymentReceiptStars';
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
    const isTon = paymentForm?.invoice?.currency === TON_CURRENCY;
    const itemPrice = paymentForm ? +paymentForm.invoice.prices[0].amount :
      this.chatInvite ? +this.chatInvite.subscription_pricing.amount : +this.subscription.pricing.amount;
    this.result = 'pending';
    try {
      if(this.subscription) {
        await this.managers.appPaymentsManager.changeStarsSubscription(this.subscription.id, !this.subscription.pFlags.canceled);
      } else {
        const balance = await this.managers.appPaymentsManager[isTon ? 'getStarsStatusTon' : 'getStarsStatus']();
        if(bigInt(balance.balance.amount).lt(itemPrice)) throw makeError('BALANCE_TOO_LOW');
        await this.managers.appPaymentsManager.sendStarsForm(this.inputInvoice, paymentForm?.form_id || this.chatInvite.subscription_form_id);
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
    this.setPaymentForm(await this.managers.appPaymentsManager.getPaymentForm(this.inputInvoice));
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
