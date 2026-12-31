import {createManagerService} from '../transport';

export const accountBindings = Object.freeze({
  acceptUrlAuth: ['appSeamlessLoginManager', 'acceptUrlAuth'],
  confirmUnconfirmedAuthorization: ['appAccountManager', 'confirmUnconfirmedAuthorization'],
  declineUrlAuth: ['appSeamlessLoginManager', 'declineUrlAuth'],
  dismissSuggestion: ['appPromoManager', 'dismissSuggestion'],
  finishExportSession: ['appExportManager', 'finishTakeoutSession'],
  getAuthorizations: ['appAccountManager', 'getAuthorizations'],
  getChannelDefaultEmojiStatuses: ['appAccountManager', 'getChannelDefaultEmojiStatuses'],
  getChannelRestrictedStatusEmojis: ['appAccountManager', 'getChannelRestrictedStatusEmojis'],
  getContactBirthdays: ['appPromoManager', 'getContactBirthdays'],
  getExportHistory: ['appExportManager', 'getTakeoutHistory'],
  getExportRanges: ['appExportManager', 'getSplitRanges'],
  getNotifyPeerTypeSettings: ['appNotificationsManager', 'getNotifyPeerTypeSettings'],
  getPromoData: ['appPromoManager', 'getPromoData'],
  getSavedRingtones: ['appAccountManager', 'getSavedRingtones'],
  getUnconfirmedAuthorizations: ['appAccountManager', 'getUnconfirmedAuthorizations'],
  getWebAuthorizations: ['appSeamlessLoginManager', 'getWebAuthorizations'],
  isPeerLocalMuted: ['appNotificationsManager', 'isPeerLocalMuted'],
  requestUrlAuth: ['appSeamlessLoginManager', 'requestUrlAuth'],
  resetAuthorization: ['appAccountManager', 'resetAuthorization'],
  saveRingtone: ['appAccountManager', 'saveRingtone'],
  sendVerifyEmailCode: ['appAccountManager', 'sendVerifyEmailCode'],
  startExportSession: ['appExportManager', 'initTakeoutSession'],
  updateColor: ['appAccountManager', 'updateColor'],
  uploadRingtone: ['appAccountManager', 'uploadRingtone'],
  verifyEmail: ['appAccountManager', 'verifyEmail']
});

export function createAccountService(context) {
  return createManagerService(accountBindings, context);
}
