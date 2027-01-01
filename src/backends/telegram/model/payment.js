import {
  CurrencyAmountKind,
  PaymentFormKind,
  PaymentReceiptKind,
  PaymentResultKind,
  TransactionPeerKind
} from '@backend/model/kinds.js';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';

const AMOUNT_KIND_MAP = Object.freeze({
  starsAmount: CurrencyAmountKind.STARS,
  starsTonAmount: CurrencyAmountKind.TON
});

const FORM_KIND_MAP = Object.freeze({
  'payments.paymentForm': PaymentFormKind.REGULAR,
  'payments.paymentFormStars': PaymentFormKind.STARS,
  'payments.paymentFormStarGift': PaymentFormKind.STAR_GIFT
});

const RECEIPT_KIND_MAP = Object.freeze({
  'payments.paymentReceipt': PaymentReceiptKind.REGULAR,
  'payments.paymentReceiptStars': PaymentReceiptKind.STARS
});

const RESULT_KIND_MAP = Object.freeze({
  'payments.paymentResult': PaymentResultKind.COMPLETED,
  'payments.paymentVerificationNeeded': PaymentResultKind.VERIFICATION_NEEDED
});

const TRANSACTION_PEER_KIND_MAP = Object.freeze({
  starsTransactionPeerFragment: TransactionPeerKind.FRAGMENT,
  starsTransactionPeerPremiumBot: TransactionPeerKind.PREMIUM_BOT,
  starsTransactionPeerAppStore: TransactionPeerKind.APP_STORE,
  starsTransactionPeerPlayMarket: TransactionPeerKind.PLAY_MARKET,
  starsTransactionPeer: TransactionPeerKind.PEER,
  starsTransactionPeerAds: TransactionPeerKind.ADS,
  starsTransactionPeerAPI: TransactionPeerKind.API
});

export default Object.freeze({
  amountKind: (amount) => (amount && AMOUNT_KIND_MAP[amount._]) || CurrencyAmountKind.UNKNOWN,
  formKind: (form) => (form && FORM_KIND_MAP[form._]) || PaymentFormKind.UNKNOWN,
  receiptKind: (receipt) => (receipt && RECEIPT_KIND_MAP[receipt._]) || PaymentReceiptKind.UNKNOWN,
  resultKind: (result) => (result && RESULT_KIND_MAP[result._]) || PaymentResultKind.UNKNOWN,
  canSaveCredentials: (form) => !!form?.pFlags?.can_save_credentials,
  isInvoiceTest: (invoice) => !!invoice?.pFlags?.test,
  isInvoiceRecurring: (invoice) => !!invoice?.pFlags?.recurring,
  isNameRequested: (invoice) => !!invoice?.pFlags?.name_requested,
  isPhoneRequested: (invoice) => !!invoice?.pFlags?.phone_requested,
  isEmailRequested: (invoice) => !!invoice?.pFlags?.email_requested,
  isShippingAddressRequested: (invoice) => !!invoice?.pFlags?.shipping_address_requested,
  isSubscriptionCanceled: (sub) => !!sub?.pFlags?.canceled,
  isTransactionGift: (tx) => !!tx?.pFlags?.gift,
  isTransactionReaction: (tx) => !!tx?.pFlags?.reaction,
  isDataJson: (entity) => entity?._ === 'dataJSON',
  transactionPeerKind: (peer) => (peer && TRANSACTION_PEER_KIND_MAP[peer._]) || TransactionPeerKind.UNKNOWN,
  formatStarsAmount,
  createDataJson: (data) => ({_: 'dataJSON', data}),
  buildGiftStarsTransaction: ({date, id, isPrize, boostPeer, boostPeerId, peerUserId, stars, giveawayMsgId}) => ({
    _: 'starsTransaction',
    date,
    id,
    peer: {
      _: 'starsTransactionPeer',
      peer: isPrize ? (boostPeer ?? (boostPeerId !== undefined ? (boostPeerId.isUser() ? {_: 'peerUser', user_id: boostPeerId.toUserId()} : {_: 'peerChannel', channel_id: boostPeerId.toChatId()}) : undefined)) : {
        _: 'peerUser',
        user_id: peerUserId
      }
    },
    pFlags: {
      gift: isPrize ? undefined : true
    },
    amount: formatStarsAmount(stars),
    giveaway_post_id: isPrize ? giveawayMsgId : undefined
  })
});
