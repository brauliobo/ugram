/** Documented errors of the payment, gift and temporary password methods (core.telegram.org/method/<name>). */
export const PAYMENT_ERRORS = {
  'account.getTmpPassword': {
    PASSWORD_HASH_INVALID: 400,
    PASSWORD_MISSING: 400,
    SRP_ID_INVALID: 400,
    SRP_PASSWORD_CHANGED: 400
  },
  'bots.updateStarRefProgram': {
    BOT_INVALID: 400,
    STARREF_AWAITING_END: 400,
    STARREF_PERMILLE_INVALID: 400,
    STARREF_PERMILLE_TOO_LOW: 400
  },
  'payments.getGiveawayInfo': {MESSAGE_ID_INVALID: 400},
  'payments.getUniqueStarGiftValueInfo': {STARGIFT_SLUG_INVALID: 400},
  'payments.sendStarGiftOffer': {STARGIFT_SLUG_INVALID: 400},
  'payments.resolveStarGiftOffer': {MESSAGE_ID_INVALID: 400},
  'payments.getPaymentForm': {
    STARGIFT_NOT_FOUND: 400,
    FORM_EXPIRED: 400,
    INVOICE_INVALID: 400,
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'payments.getPaymentReceipt': {
    MESSAGE_ID_INVALID: 400,
    PAYMENT_REQUIRED: 402,
    PEER_ID_INVALID: 400
  },
  'payments.validateRequestedInfo': {
    MESSAGE_ID_INVALID: 400,
    ADDRESS_CITY_INVALID: 400,
    ADDRESS_COUNTRY_INVALID: 400,
    ADDRESS_POSTCODE_INVALID: 400,
    ADDRESS_STATE_INVALID: 400,
    ADDRESS_STREET_LINE1_INVALID: 400,
    ADDRESS_STREET_LINE2_INVALID: 400,
    REQ_INFO_EMAIL_INVALID: 400,
    REQ_INFO_NAME_INVALID: 400,
    REQ_INFO_PHONE_INVALID: 400,
    SHIPPING_NOT_AVAILABLE: 400
  },
  'payments.sendPaymentForm': {
    FORM_EXPIRED: 400,
    MESSAGE_ID_INVALID: 400,
    PAYMENT_FAILED: 400,
    TMP_PASSWORD_DISABLED: 400,
    TMP_PASSWORD_INVALID: 400
  },
  'payments.sendStarsForm': {
    FORM_UNSUPPORTED: 400,
    BALANCE_TOO_LOW: 400,
    FORM_EXPIRED: 400,
    MESSAGE_ID_INVALID: 400,
    STARGIFT_NOT_FOUND: 400,
    STARGIFT_PEER_INVALID: 400,
    STARGIFT_USAGE_LIMITED: 400,
    USER_DISALLOWED_STARGIFTS: 400
  },
  'payments.checkCanSendGift': {
    STARGIFT_INVALID: 400,
    STARGIFT_USAGE_LIMITED: 400
  },
  'payments.getStarsRevenueStats': {
    CHAT_ADMIN_REQUIRED: 400,
    PEER_ID_INVALID: 400
  },
  'payments.getStarsRevenueWithdrawalUrl': {
    BALANCE_TOO_LOW: 400,
    CHAT_ADMIN_REQUIRED: 400,
    PASSWORD_HASH_INVALID: 400,
    PEER_ID_INVALID: 400,
    SRP_ID_INVALID: 400
  },
  'payments.getStarsRevenueAdsAccountUrl': {
    CHAT_ADMIN_REQUIRED: 400,
    PEER_ID_INVALID: 400
  },
  'payments.connectStarRefBot': {
    BOT_INVALID: 400,
    PEER_ID_INVALID: 400,
    STARREF_EXPIRED: 400
  },
  'payments.editConnectedStarRefBot': {
    PEER_ID_INVALID: 400,
    STARREF_HASH_EXPIRED: 400
  },
  'payments.getStarsTransactions': {
    PEER_ID_INVALID: 400
  },
  'payments.upgradeStarGift': {
    STARGIFT_ALREADY_UPGRADED: 400,
    STARGIFT_NOT_FOUND: 400
  },
  'payments.transferStarGift': {
    STARGIFT_NOT_FOUND: 400,
    STARGIFT_TRANSFER_TOO_EARLY_60: 400
  },
  'payments.getUniqueStarGift': {
    STARGIFT_NOT_FOUND: 400
  },
  'payments.getStarGiftAuctionState': {
    STARGIFT_NOT_FOUND: 400
  },
  'premium.applyBoost': {
    BOOST_NOT_MODIFIED: 400,
    PREMIUM_ACCOUNT_REQUIRED: 400,
    PREMIUM_GIFTED_USERS: 400
  },
  'payments.checkGiftCode': {
    GIFT_SLUG_EXPIRED: 400
  },
  'payments.applyGiftCode': {
    GIFT_SLUG_EXPIRED: 400
  }
};
