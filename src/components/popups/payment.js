import backend from '@backend';
import {PaymentFormKind, PaymentReceiptKind} from '@backend/model';

export default class PopupPayment {
  static async create(options = {}) {
    let paymentForm = options.paymentForm;
    if(!paymentForm && !options.transaction && !options.noPaymentForm) {
      paymentForm = options.isReceipt ?
        await backend.payments.getPaymentReceipt(options.message.peerId, backend.model.media.receiptMessageId(options.message.media) || backend.model.message.id(options.message)) :
        await backend.payments.getPaymentForm(options.inputInvoice);
    }
    const useStars = options.noPaymentForm || options.transaction || options.giftAction ||
      backend.model.payment.formKind(paymentForm) === PaymentFormKind.STARS ||
      backend.model.payment.receiptKind(paymentForm) === PaymentReceiptKind.STARS ||
      backend.model.payment.formKind(paymentForm) === PaymentFormKind.STAR_GIFT;
    const {default: Constructor} = useStars ? await import('./starsPay') : await import('./paymentLegacy');
    const popup = new Constructor(options);
    popup.setPaymentForm(paymentForm);
    return popup;
  }
}
