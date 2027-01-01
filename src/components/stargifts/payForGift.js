import backend from '@backend';
import {PaymentResultKind} from '@backend/model';
import {i18n} from '@lib/langPack';

export async function payForGift(invoice, amount, {giftId, currency = backend.constants.virtualCurrency} = {}) {
  if(giftId !== undefined) {
    const reason = await backend.payments.checkGiftAvailability(giftId);
    if(reason) throw new Error(reason);
  }
  const form = await backend.payments.getPaymentForm(invoice);
  const {prices, currency: quoted} = backend.model.payment.invoiceDetails(form.invoice);
  const total = prices.reduce((sum, price) => sum + BigInt(price.amount), 0n);
  if(quoted !== currency || total !== BigInt(amount)) throw new Error(i18n('StarGiftPriceChanged').textContent);
  const result = await backend.payments.sendStarsForm(invoice, backend.model.payment.formDetails(form).formId);
  if(backend.model.payment.resultKind(result) !== PaymentResultKind.COMPLETED) {
    throw new Error(i18n('Error.AnError').textContent);
  }
}
