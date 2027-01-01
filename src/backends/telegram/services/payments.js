import {createManagerService} from '../transport';

function affiliateProgram(program) {
  return program && {
    commission: program.commission_permille / 1000,
    durationMonths: program.duration_months,
    endsAt: program.end_date
  };
}

export const paymentsBindings = Object.freeze({
  applyBoost: ['appBoostsManager', 'applyBoost'],
  applyGiftCode: ['appPaymentsManager', 'applyGiftCode'],
  changeStarsSubscription: ['appPaymentsManager', 'changeStarsSubscription'],
  checkGiftCode: ['appPaymentsManager', 'checkGiftCode'],
  clearSavedInfo: ['appPaymentsManager', 'clearSavedInfo'],
  connectStarRefBot: ['appPaymentsManager', 'connectStarRefBot'],
  checkGiftAvailability: ['appGiftsManager', 'checkCanSendGift', undefined, (result) => result.reason?.text],
  convertGift: ['appGiftsManager', 'convertGift'],
  setGiftNotifications: ['appGiftsManager', 'toggleChatStarGiftNotifications'],
  reorderGiftCollections: ['appGiftsManager', 'reorderStarGiftCollections'],
  getResaleGifts: ['appGiftsManager', 'getResaleOptions'],
  getGiftAuctions: ['appGiftsManager', 'getActiveStarGiftAuctions'],
  getAuctionWinnings: ['appGiftsManager', 'getStarGiftAuctionAcquiredGifts'],
  getGiftAttributes: ['appGiftsManager', 'getGiftUpgradeAttributes'],
  craftStarGift: ['appGiftsManager', 'craftStarGift'],
  createCollection: ['appGiftsManager', 'createCollection'],
  createGiftOffer: ['appGiftsManager', 'createGiftOffer'],
  deleteCollection: ['appGiftsManager', 'deleteCollection'],
  editConnectedStarRefBot: ['appPaymentsManager', 'editConnectedStarRefBot', ({peerId, link, revoked}) => [peerId, link, revoked]],
  getUserBoosts: ['appBoostsManager', 'getUserBoosts', (peerId, userId) => [peerId, userId.toUserId()], (res) => res.boosts],
  getBoostsList: ['appBoostsManager', 'getBoostsList', undefined, (res) => ({boosts: res.boosts, count: res.count, nextOffset: res.next_offset})],
  getBoostsStatus: ['appBoostsManager', 'getBoostsStatus'],
  getConnectedStarRefBots: ['appPaymentsManager', 'getConnectedStarRefBots'],
  getCraftStarGifts: ['appGiftsManager', 'getCraftStarGifts'],
  getFloorPrice: ['appGiftsManager', 'getFloorPrice'],
  getGiftBySlug: ['appGiftsManager', 'getGiftBySlug'],
  getGiftValue: ['appGiftsManager', 'getGiftValue'],
  getGiveawayInfo: ['appPaymentsManager', 'getGiveawayInfo'],
  getMyBoosts: ['appBoostsManager', 'getMyBoosts'],
  getPaymentForm: ['appPaymentsManager', 'getPaymentForm'],
  getPaymentReceipt: ['appPaymentsManager', 'getPaymentReceipt'],
  getPinnedGifts: ['appGiftsManager', 'getPinnedGifts'],
  getPremiumBot: ['appPaymentsManager', 'getPremiumBot'],
  getPremiumGiftCodeOptions: ['appPaymentsManager', 'getPremiumGiftCodeOptions'],
  getPremiumGiftOptions: ['appGiftsManager', 'getPremiumGiftOptions'],
  getPremiumPromo: ['appPaymentsManager', 'getPremiumPromo'],
  getPremiumPromoOrder: ['appPaymentsManager', 'getPremiumPromoOrder'],
  getProfileGifts: ['appGiftsManager', 'getProfileGifts'],
  getStarGiftAuctionState: ['appGiftsManager', 'getStarGiftAuctionState'],
  getStarGiftOptions: ['appGiftsManager', 'getStarGiftOptions'],
  getStarGiftWithdrawalUrl: ['appPaymentsManager', 'getStarGiftWithdrawalUrl'],
  getStarsGiftOptions: ['appPaymentsManager', 'getStarsGiftOptions'],
  getStarsGiveawayOptions: ['appPaymentsManager', 'getStarsGiveawayOptions'],
  getStarsRevenueAdsAccountUrl: ['appPaymentsManager', 'getStarsRevenueAdsAccountUrl'],
  getStarsRevenueStats: ['appPaymentsManager', 'getStarsRevenueStats', ({peerId, dark, ton, overwrite}) => [peerId, dark, ton, overwrite]],
  getStarsRevenueWithdrawalUrl: ['appPaymentsManager', 'getStarsRevenueWithdrawalUrl'],
  getStarsStatus: ['appPaymentsManager', 'getStarsStatus'],
  getStarsStatusTon: ['appPaymentsManager', 'getStarsStatusTon'],
  getStarsTopupOptions: ['appPaymentsManager', 'getStarsTopupOptions'],
  getStarsSubscriptions: ['appPaymentsManager', 'getStarsSubscriptions'],
  fulfillStarsSubscription: ['appPaymentsManager', 'fulfillStarsSubscription'],
  getStarsTransaction: ['appPaymentsManager', 'getStarsTransactionsByID'],
  getSavedOrderInfo: ['appPaymentsManager', 'getSavedInfo', undefined, (result) => result.saved_info],
  getBankCardDetails: ['appPaymentsManager', 'getBankCardData', undefined, (result) => ({
    title: result.title,
    links: result.open_urls.map(({name, url}) => ({name, url}))
  })],
  getAffiliateProgram: ['appBotsManager', 'getAffiliateProgram', undefined, ({program, min, max}) => ({
    program: affiliateProgram(program), min: min / 1000, max: max / 1000
  })],
  updateAffiliateProgram: ['appBotsManager', 'updateBotStarRefProgram', ({botId, commission, durationMonths}) => [{
    botId, commissionPermille: Math.round(commission * 1000), durationMonths
  }], affiliateProgram],
  getConnectedStarRefBot: ['appPaymentsManager', 'getConnectedStarRefBot'],
  getStarsTransactions: ['appPaymentsManager', 'getStarsTransactions', ({offset, inbound, ton, peerId}) => [offset, inbound, ton, peerId]],
  getSuggestedStarRefBots: ['appPaymentsManager', 'getSuggestedStarRefBots'],
  getUpgradePreview: ['appGiftsManager', 'getUpgradePreview'],
  launchPrepaidGiveaway: ['appPaymentsManager', 'launchPrepaidGiveaway', ({peerId, id, purpose}) => [peerId, id, purpose]],
  resolveGiftOffer: ['appGiftsManager', 'resolveGiftOffer'],
  sendPaymentForm: ['appPaymentsManager', 'sendPaymentForm', ({invoice, formId, requestedInfoId, shippingOptionId, credentials, tipAmount}) => [invoice, formId, requestedInfoId, shippingOptionId, credentials, tipAmount]],
  sendStarsForm: ['appPaymentsManager', 'sendStarsForm'],
  toggleGiftHidden: ['appGiftsManager', 'toggleGiftHidden'],
  togglePinnedGift: ['appGiftsManager', 'togglePinnedGift'],
  transferStarGift: ['appGiftsManager', 'transferStarGift', ({input, toId, fromId}) => [input, toId, fromId]],
  updateCollection: ['appGiftsManager', 'updateCollection'],
  updateResalePrice: ['appGiftsManager', 'updateResalePrice'],
  upgradeStarGift: ['appGiftsManager', 'upgradeStarGift'],
  validateRequestedInfo: ['appPaymentsManager', 'validateRequestedInfo', ({invoice, info, save}) => [invoice, info, save]],
  setChannelMessagePrice: ['appChatsManager', 'updateChannelPaidMessagesPrice', ({peerId, stars, directMessagesEnabled}) => [peerId.toChatId(), stars, directMessagesEnabled]],
  cancelQueuedPaid: ['appMessagesManager', 'cancelQueuedPaidMessages'],
  confirmRepay: ['appMessagesManager', 'confirmRepayRequest'],
  flushQueuedPaid: ['appMessagesManager', 'sendQueuedPaidMessages'],
  getPaidMessagesRevenue: ['appUsersManager', 'getPaidMessagesRevenue', ({peerId, ...rest}) => [{...rest, userId: peerId}]],
  getPeerStarsAmount: ['appPeersManager', 'getPeerStarsAmount'],
  getContactRequirement: ['appUsersManager', 'getRequirementToContact'],
  setPaidMessagesException: ['appUsersManager', 'toggleNoPaidMessagesException', ({peerId, refundCharged, requirePayment, parentPeerId}) => [{userId: peerId.toUserId(), refundCharged, requirePayment, parentPeerId}]]
});

export function createPaymentsService(context) {
  return createManagerService(paymentsBindings, context);
}
