import backend from '@backend';
import {PaymentResultKind} from '@backend/model';

export async function completePayment(result, openPathAfter) {
  const kind = backend.model.payment.resultKind(result);
  if(kind === PaymentResultKind.COMPLETED) return;
  if(kind !== PaymentResultKind.VERIFICATION_NEEDED) throw new Error('Payment not completed');
  const {verifyPayment} = await import('@components/popups/paymentVerification');
  return verifyPayment(result.url, openPathAfter);
}
