import backend from '@backend';
import {TransactionPeerKind} from '@backend/model';

const TRANSACTION_PEER_TITLE_KEY_MAP = Object.freeze({
  [TransactionPeerKind.FRAGMENT]: 'Stars.Via.Fragment',
  [TransactionPeerKind.PREMIUM_BOT]: 'Stars.Via.Bot',
  [TransactionPeerKind.APP_STORE]: 'Stars.Via.App',
  [TransactionPeerKind.PLAY_MARKET]: 'Stars.Via.App'
});

export function getStarsTransactionTitleKey(transaction) {
  if(backend.model.payment.transactionSubscriptionPeriod(transaction)) return 'Stars.Subscription.Title';
  if(backend.model.payment.isTransactionGift(transaction)) return 'StarsGiftReceived';
  return TRANSACTION_PEER_TITLE_KEY_MAP[backend.model.payment.transactionPeerKind(transaction?.peer)] || 'Stars.Via.Unsupported';
}
