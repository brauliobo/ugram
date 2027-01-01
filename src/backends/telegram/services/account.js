import {emailVerificationCode} from '../model/input/misc';
import {createManagerService, invokeTelegramManager} from '../transport';

export const accountBindings = Object.freeze({
  acceptUrlAuth: ['appSeamlessLoginManager', 'acceptUrlAuth', ({url, peerId, messageId, buttonId, allowWrite}) => [url, peerId, messageId, buttonId, allowWrite]],
  cancelSignInCode: ['appAccountManager', 'cancelSignInCode'],
  updateSessionSettings: ['appAccountManager', 'changeAuthorizationSettings'],
  confirmSession: ['appAccountManager', 'confirmUnconfirmedAuthorization'],
  declineUrlAuth: ['appSeamlessLoginManager', 'declineUrlAuth'],
  deleteAccount: ['appAccountManager', 'deleteAccount'],
  deletePasskey: ['appAccountManager', 'deletePasskey'],
  dismissSuggestion: ['appPromoManager', 'dismissSuggestion'],
  exportLoginToken: ['appAccountManager', 'exportLoginToken'],
  finishExport: ['appExportManager', 'finishTakeoutSession'],
  finishPasskeyLogin: ['appAccountManager', 'finishPasskeyLogin'],
  generateLocalNotifySettingsUpdate: ['appNotificationsManager', 'generateLocalNotifySettingsUpdate'],
  getSessions: [
    'appAccountManager',
    'getAuthorizations',
    undefined,
    (result) => ({
      sessions: result.authorizations,
      ttlDays: result.authorization_ttl_days
    })
  ],
  getChannelEmojiStatuses: ['appAccountManager', 'getChannelDefaultEmojiStatuses'],
  getRestrictedChannelEmojiStatuses: ['appAccountManager', 'getChannelRestrictedStatusEmojis', undefined, (emojiList) => emojiList?.document_id || []],
  getContactBirthdays: ['appPromoManager', 'getContactBirthdays'],
  getContactJoinedNotify: ['appNotificationsManager', 'getContactSignUpNotification'],
  getExportHistory: ['appExportManager', 'getTakeoutHistory'],
  getExportRanges: ['appExportManager', 'getSplitRanges', ({force, ...rest}) => [{...rest, overwrite: force}]],
  getDefaultNotifySettings: ['appNotificationsManager', 'getNotifyPeerTypeSettings'],
  getNotifySettings: ['appNotificationsManager', 'getNotifySettings'],
  getPasskeyLoginOptions: ['appAccountManager', 'getPasskeyLoginOptions'],
  getPasskeys: ['appAccountManager', 'getPasskeys'],
  getPromoData: ['appPromoManager', 'getPromoData'],
  getReactionsNotifySettings: ['appNotificationsManager', 'getReactionsNotifySettings'],
  getSavedRingtones: ['appAccountManager', 'getSavedRingtones'],
  getSuggestedLanguage: ['appAccountManager', 'getSuggestedLanguageCode'],
  getUnconfirmedSessions: ['appAccountManager', 'getUnconfirmedAuthorizations'],
  getWebSessions: ['appSeamlessLoginManager', 'getWebAuthorizations'],
  importLoginToken: ['appAccountManager', 'importLoginToken'],
  importWebTokenAuthorization: ['appAccountManager', 'importWebTokenAuthorization'],
  beginPasskeyRegistration: ['appAccountManager', 'initPasskeyRegistration'],
  isMuted: ['appNotificationsManager', 'isMuted'],
  isPeerMuted: ['appNotificationsManager', 'isPeerLocalMuted'],
  prepareSignIn: ['appAccountManager', 'prepareSignIn'],
  finishPasskeyRegistration: ['appAccountManager', 'registerPasskey'],
  reportMissingSignInCode: ['appAccountManager', 'reportMissingSignInCode'],
  requestUrlAuth: ['appSeamlessLoginManager', 'requestUrlAuth', ({url, peerId, messageId, buttonId}) => [url, peerId, messageId, buttonId]],
  resendSignInCode: ['appAccountManager', 'resendSignInCode'],
  terminateSession: ['appAccountManager', 'resetAuthorization'],
  terminateOtherSessions: ['appAccountManager', 'resetAuthorizations'],
  resetLoginEmail: ['appAccountManager', 'resetLoginEmail'],
  terminateWebSession: ['appSeamlessLoginManager', 'resetWebAuthorization'],
  terminateAllWebSessions: ['appSeamlessLoginManager', 'resetWebAuthorizations'],
  saveRingtone: ['appAccountManager', 'saveRingtone'],
  sendSignInCode: ['appAccountManager', 'sendSignInCode'],
  sendVerifyEmailCode: ['appAccountManager', 'sendVerifyEmailCode'],
  setSessionTtlDays: ['appAccountManager', 'setAuthorizationTTL'],
  setContactSignUpNotification: ['appNotificationsManager', 'setContactSignUpNotification'],
  setPasskeyLoginBaseDcId: ['appAccountManager', 'setPasskeyLoginBaseDcId'],
  setReactionsNotifySettings: ['appNotificationsManager', 'setReactionsNotifySettings'],
  signUp: ['appAccountManager', 'signUp'],
  startExport: ['appExportManager', 'initTakeoutSession'],
  updateAccentColor: ['appAccountManager', 'updateColor', ({colorId, ...rest}) => [{...rest, color: colorId}]],
  updateNotifySettings: ['appNotificationsManager', 'updateNotifySettings'],
  uploadRingtone: ['appAccountManager', 'uploadRingtone'],
  verifyEmail: ['appAccountManager', 'verifyEmail'],
  getPeerColors: ['apiManager', 'getPeerColors'],
  setThemeParams: ['apiManager', 'setThemeParams']
});

/** A code that went to the login email is proven as an email verification, not as a phone code. */
function signInParams({type, phone_number, phone_code_hash}, code) {
  const proof = type._ === 'auth.sentCodeTypeEmailCode' ? {email_verification: emailVerificationCode(code)} : {phone_code: code};
  return {phone_number, phone_code_hash, ...proof};
}

export function createAccountService(context) {
  return {
    ...createManagerService(accountBindings, context),
    signIn({sentCode, code}) {
      return invokeTelegramManager('appAccountManager', 'signIn', [signInParams(sentCode, code)], context);
    }
  };
}
