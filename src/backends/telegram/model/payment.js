import {
  CurrencyAmountKind,
  PaymentFormKind,
  PaymentReceiptKind,
  PaymentResultKind,
  TransactionPeerKind
} from '@backend/model/kinds.js';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import {EMPTY_LIST, peerRefFromId, refPeerId, userPeerId} from './values';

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
  isTransactionGift: (tx) => !!tx?.pFlags?.gift,
  isTransactionReaction: (tx) => !!tx?.pFlags?.reaction,
  isWithdrawalEnabled: (status) => !!status?.pFlags?.withdrawal_enabled,
  transactionSubscriptionPeriod: (tx) => tx?.subscription_period,
  isDataJson: (entity) => entity?._ === 'dataJSON',
  transactionPeerKind: (peer) => (peer && TRANSACTION_PEER_KIND_MAP[peer._]) || TransactionPeerKind.UNKNOWN,
  formatStarsAmount,
  createDataJson: (data) => ({_: 'dataJSON', data}),
  formDetails: (form) => form && {
    formId: form.form_id,
    invoice: form.invoice,
    providerPeerId: userPeerId(form.provider_id),
    url: form.url,
    nativeProvider: form.native_provider,
    nativeParams: form.native_params ? JSON.parse(form.native_params.data) : undefined,
    savedInfo: form._ === 'payments.paymentReceipt' ? form.info : form.saved_info,
    savedCredentials: form.saved_credentials,
    additionalMethods: form.additional_methods,
    shipping: form.shipping,
    tipAmount: form.tip_amount,
    credentialsTitle: form.credentials_title,
    title: form.title,
    description: form.description
  },
  invoiceDetails: (invoice) => invoice && {
    currency: invoice.currency,
    prices: invoice.prices,
    maxTipAmount: invoice.max_tip_amount,
    suggestedTipAmounts: invoice.suggested_tip_amounts,
    termsUrl: invoice.terms_url
  },
  requestedInfoDetails: (info) => info && {
    name: info.name,
    email: info.email,
    phone: info.phone,
    shippingAddress: info.shipping_address ? {
      streetLine1: info.shipping_address.street_line1,
      streetLine2: info.shipping_address.street_line2,
      city: info.shipping_address.city,
      state: info.shipping_address.state,
      countryIso2: info.shipping_address.country_iso2,
      postCode: info.shipping_address.post_code
    } : undefined
  },
  validatedInfoDetails: (info) => info && {
    id: info.id,
    shippingOptions: info.shipping_options
  },
  temporaryPasswordDetails: (tmp) => tmp && {
    tmpPassword: tmp.tmp_password,
    validUntil: tmp.valid_until
  },
  revenueStatusDetails: (status) => status && {
    currentBalance: status.current_balance,
    availableBalance: status.available_balance,
    overallRevenue: status.overall_revenue,
    nextWithdrawalAt: status.next_withdrawal_at
  },
  starRefBots: (result) => {
    const bots = result._ === 'payments.connectedStarRefBots' ? result.connected_bots : result.suggested_bots;
    return bots.map((item) => ({
      url:       item.url,
      botPeerId: userPeerId(item.bot_id),
      revenue:   item.revenue
    }));
  },
  starsSubscriptionsPage: (result) => ({
    items: (result.subscriptions ?? EMPTY_LIST).map((item) => ({
      id: item.id,
      peerId: refPeerId(item.peer),
      title: item.title,
      pricing: item.pricing,
      until: item.until_date,
      canceled: !!item.pFlags?.canceled,
      ended: !!item.pFlags?.bot_canceled,
      canRejoin: !!item.pFlags?.can_refulfill,
      missingBalance: !!item.pFlags?.missing_balance
    })),
    nextOffset: result.subscriptions_next_offset
  }),
  isTransactionRefund: (transaction) => !!transaction.pFlags?.refund,
  starsTransactionsPage: (result) => ({
    items: result.history ?? EMPTY_LIST,
    nextOffset: result.next_offset || ''
  }),
  boostsStatusDetails: (status) => status && {
    level: status.level,
    boosts: status.boosts,
    currentLevelBoosts: status.current_level_boosts,
    nextLevelBoosts: status.next_level_boosts
  },
  myBoostsList: (myBoosts) => (myBoosts ? myBoosts.my_boosts.map((entry) => ({
    slot: entry.slot,
    peerId: entry.peer ? refPeerId(entry.peer) : undefined,
    expires: entry.expires,
    cooldownUntilDate: entry.cooldown_until_date || 0
  })) : EMPTY_LIST),
  starsGiveawayOptionDetails: (option) => option && {
    stars: option.stars,
    amount: option.amount,
    currency: option.currency,
    yearlyBoosts: option.yearly_boosts,
    winners: option.winners
  },
  premiumPromoDetails: (promo) => promo && {
    videoSections: promo.video_sections,
    videos: promo.videos,
    statusText: promo.status_text,
    statusEntities: promo.status_entities,
    periodOptions: promo.period_options.map((option) => ({
      months: option.months,
      currency: option.currency,
      amount: option.amount,
      botUrl: option.bot_url
    }))
  },
  buildGiftStarsTransaction: ({date, id, isPrize, boostPeerId, peerUserId, stars, giveawayMsgId}) => ({
    _: 'starsTransaction',
    date,
    id,
    peer: {
      _: 'starsTransactionPeer',
      peer: peerRefFromId(isPrize ? boostPeerId : peerUserId)
    },
    pFlags: {
      gift: isPrize ? undefined : true
    },
    amount: formatStarsAmount(stars),
    giveaway_post_id: isPrize ? giveawayMsgId : undefined
  })
});
