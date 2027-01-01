import backend from '@backend';
import {formatNanoton} from '@helpers/paymentsWrapCurrencyAmount';

export function formatWalletAmount(amount, ton) {
  return ton ? formatNanoton(String(amount.amount), 9) : String(backend.model.payment.formatStarsAmount(amount));
}
