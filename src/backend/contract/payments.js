import {defineDomainContract, command, query} from './declare';

export const paymentsContract = defineDomainContract({
  domain: 'payments',
  methods: {
    applyBoost: command({feature: 'payments.premium'}),
    applyGiftCode: command({feature: 'payments.premium'}),
    changeStarsSubscription: command({feature: 'payments.stars'}),
    checkGiftCode: query({feature: 'payments.premium'}),
    clearSavedInfo: command({feature: 'payments.checkout'}),
    connectStarRefBot: command({feature: 'payments.stars'}),
    craftStarGift: command({feature: 'payments.gifts'}),
    createCollection: command({feature: 'payments.gifts'}),
    createGiftOffer: command({feature: 'payments.gifts'}),
    deleteCollection: command({feature: 'payments.gifts'}),
    editConnectedStarRefBot: command({feature: 'payments.stars'}),
    getBoostsList: query({feature: 'payments.premium'}),
    getBoostsStatus: query({feature: 'payments.premium'}),
    getConnectedStarRefBots: query({feature: 'payments.stars'}),
    getCraftStarGifts: query({feature: 'payments.gifts'}),
    getFloorPrice: query({feature: 'payments.gifts'}),
    getGiftBySlug: query({feature: 'payments.gifts'}),
    getGiftValue: query({feature: 'payments.gifts'}),
    getGiveawayInfo: query({feature: 'payments.premium'}),
    getMyBoosts: query({feature: 'payments.premium'}),
    getPaymentForm: query({
      feature: 'payments.checkout',
      params: ['invoice'],
      returns: 'PaymentForm'
    }),
    getPaymentReceipt: query({
      feature: 'payments.checkout',
      params: ['peerId', 'messageId'],
      returns: 'PaymentReceipt'
    }),
    getPinnedGifts: query({feature: 'payments.gifts'}),
    getPremiumBot: query({feature: 'payments.premium'}),
    getPremiumGiftCodeOptions: query({feature: 'payments.premium'}),
    getPremiumGiftOptions: query({feature: 'payments.premium'}),
    getPremiumPromo: query({feature: 'payments.premium'}),
    getPremiumPromoOrder: query({feature: 'payments.premium'}),
    getProfileGifts: query({feature: 'payments.gifts'}),
    getStarGiftAuctionState: query({feature: 'payments.gifts'}),
    getStarGiftOptions: query({feature: 'payments.gifts'}),
    getStarGiftWithdrawalUrl: query({feature: 'payments.gifts'}),
    getStarsGiftOptions: query({feature: 'payments.gifts'}),
    getStarsGiveawayOptions: query({feature: 'payments.premium'}),
    getStarsRevenueAdsAccountUrl: query({feature: 'payments.stars'}),
    getStarsRevenueStats: query({feature: 'payments.stars'}),
    getStarsRevenueWithdrawalUrl: query({feature: 'payments.stars'}),
    getStarsStatus: query({feature: 'payments.stars'}),
    getStarsStatusTon: query({feature: 'payments.stars'}),
    getStarsTopupOptions: query({feature: 'payments.stars'}),
    getStarsTransactions: query({feature: 'payments.stars'}),
    getSuggestedStarRefBots: query({feature: 'payments.stars'}),
    getUpgradePreview: query({feature: 'payments.gifts'}),
    launchPrepaidGiveaway: command({feature: 'payments.premium'}),
    resolveGiftOffer: query({feature: 'payments.gifts'}),
    sendPaymentForm: command({
      feature: 'payments.checkout',
      params: ['{invoice, formId, requestedInfoId?, shippingOptionId?, credentials, tipAmount?}'],
      returns: 'PaymentResult'
    }),
    sendStarsForm: command({
      feature: 'payments.stars',
      params: ['invoice', 'formId'],
      returns: 'PaymentResult'
    }),
    toggleGiftHidden: command({feature: 'payments.gifts'}),
    togglePinnedGift: command({feature: 'payments.gifts'}),
    transferStarGift: command({feature: 'payments.gifts'}),
    updateCollection: command({feature: 'payments.gifts'}),
    updateResalePrice: command({feature: 'payments.gifts'}),
    upgradeStarGift: command({feature: 'payments.gifts'}),
    validateRequestedInfo: command({
      feature: 'payments.checkout',
      params: ['{invoice, info, save?}'],
      returns: 'ValidatedPaymentInfo'
    }),
    setChannelMessagePrice: command({feature: 'payments.stars'}),
    cancelQueuedPaid: query({feature: 'payments.stars'}),
    confirmRepay: command({feature: 'payments.stars'}),
    flushQueuedPaid: command({feature: 'payments.stars'}),
    getPaidMessagesRevenue: query({feature: 'payments.stars'}),
    getPeerStarsAmount: query({feature: 'payments.stars', params: ['{peerId, fresh?, onlyCached?}'], returns: 'number | undefined'}),
    getContactRequirement: query({feature: 'payments.stars'}),
    setPaidMessagesException: command({feature: 'payments.stars'})
  }
});
