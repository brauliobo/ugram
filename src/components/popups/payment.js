import PopupStarsPay from './starsPay';
import PopupPaymentLegacy from './paymentLegacy';
import rootScope from '@lib/rootScope';
import backend from '@backend';

export default class PopupPayment {
  static async create(options = {}) {
    let paymentForm = options.paymentForm;
    if(!paymentForm && !options.transaction && !options.noPaymentForm) {
      paymentForm = options.isReceipt ?
        await backend.payments.getPaymentReceipt(options.message.peerId, options.message.media.receipt_msg_id || options.inputInvoice.msg_id) :
        await backend.payments.getPaymentForm(options.inputInvoice);
    }
    const Constructor = options.noPaymentForm || options.transaction || options.giftAction ||
      paymentForm?._ === 'payments.paymentFormStars' ||
      paymentForm?._ === 'payments.paymentReceiptStars' ||
      paymentForm?._ === 'payments.paymentFormStarGift' ? PopupStarsPay : PopupPaymentLegacy;
    const popup = new Constructor(options);
    popup.setPaymentForm(paymentForm);
    return popup;
  }

  static createRow(options) {
    return PopupPaymentLegacy.createRow(options);
  }

  static getCardDetailsInfo(card) {
    return PopupPaymentLegacy.getCardDetailsInfo(card);
  }
}
