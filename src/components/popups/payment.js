import PopupStarsPay from './starsPay';
import PopupPaymentLegacy from './paymentLegacy';
import rootScope from '@lib/rootScope';
import backend from '@backend';
import {PaymentFormKind, PaymentReceiptKind} from '@backend/model';

export default class PopupPayment {
  static async create(options = {}) {
    let paymentForm = options.paymentForm;
    if(!paymentForm && !options.transaction && !options.noPaymentForm) {
      paymentForm = options.isReceipt ?
        await backend.payments.getPaymentReceipt(options.message.peerId, backend.model.media.receiptMessageId(options.message.media) || backend.model.payment.invoiceMessageId(options.inputInvoice)) :
        await backend.payments.getPaymentForm(options.inputInvoice);
    }
    const Constructor = options.noPaymentForm || options.transaction || options.giftAction ||
      backend.model.payment.formKind(paymentForm) === PaymentFormKind.STARS ||
      backend.model.payment.receiptKind(paymentForm) === PaymentReceiptKind.STARS ||
      backend.model.payment.formKind(paymentForm) === PaymentFormKind.STAR_GIFT ? PopupStarsPay : PopupPaymentLegacy;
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
