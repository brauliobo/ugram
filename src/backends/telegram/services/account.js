import {emailVerificationCode} from '../model/input/misc';
import {createManagerService, invokeTelegramManager} from '../transport';

export const accountBindings = Object.freeze({
  acceptUrlAuth: ['appSeamlessLoginManager', 'acceptUrlAuth'],
  cancelSignInCode: ['appAccountManager', 'cancelSignInCode'],
  changeAuthorizationSettings: ['appAccountManager', 'changeAuthorizationSettings'],
  confirmUnconfirmedAuthorization: ['appAccountManager', 'confirmUnconfirmedAuthorization'],
  declineUrlAuth: ['appSeamlessLoginManager', 'declineUrlAuth'],
  deleteAccount: ['appAccountManager', 'deleteAccount'],
  deletePasskey: ['appAccountManager', 'deletePasskey'],
  dismissSuggestion: ['appPromoManager', 'dismissSuggestion'],
  exportLoginToken: ['appAccountManager', 'exportLoginToken'],
  finishExportSession: ['appExportManager', 'finishTakeoutSession'],
  finishPasskeyLogin: ['appAccountManager', 'finishPasskeyLogin'],
  generateLocalNotifySettingsUpdate: ['appNotificationsManager', 'generateLocalNotifySettingsUpdate'],
  getAuthorizations: ['appAccountManager', 'getAuthorizations'],
  getChannelDefaultEmojiStatuses: ['appAccountManager', 'getChannelDefaultEmojiStatuses'],
  getChannelRestrictedStatusEmojis: ['appAccountManager', 'getChannelRestrictedStatusEmojis'],
  getContactBirthdays: ['appPromoManager', 'getContactBirthdays'],
  getContactSignUpNotification: ['appNotificationsManager', 'getContactSignUpNotification'],
  getExportHistory: ['appExportManager', 'getTakeoutHistory'],
  getExportRanges: ['appExportManager', 'getSplitRanges'],
  getNotifyPeerTypeSettings: ['appNotificationsManager', 'getNotifyPeerTypeSettings'],
  getNotifySettings: ['appNotificationsManager', 'getNotifySettings'],
  getPasskeyLoginOptions: ['appAccountManager', 'getPasskeyLoginOptions'],
  getPasskeys: ['appAccountManager', 'getPasskeys'],
  getPromoData: ['appPromoManager', 'getPromoData'],
  getReactionsNotifySettings: ['appNotificationsManager', 'getReactionsNotifySettings'],
  getSavedRingtones: ['appAccountManager', 'getSavedRingtones'],
  getSuggestedLanguageCode: ['appAccountManager', 'getSuggestedLanguageCode'],
  getUnconfirmedAuthorizations: ['appAccountManager', 'getUnconfirmedAuthorizations'],
  getWebAuthorizations: ['appSeamlessLoginManager', 'getWebAuthorizations'],
  importLoginToken: ['appAccountManager', 'importLoginToken'],
  importWebTokenAuthorization: ['appAccountManager', 'importWebTokenAuthorization'],
  initPasskeyRegistration: ['appAccountManager', 'initPasskeyRegistration'],
  isMuted: ['appNotificationsManager', 'isMuted'],
  isPeerLocalMuted: ['appNotificationsManager', 'isPeerLocalMuted'],
  prepareSignIn: ['appAccountManager', 'prepareSignIn'],
  registerPasskey: ['appAccountManager', 'registerPasskey'],
  reportMissingSignInCode: ['appAccountManager', 'reportMissingSignInCode'],
  requestUrlAuth: ['appSeamlessLoginManager', 'requestUrlAuth'],
  resendSignInCode: ['appAccountManager', 'resendSignInCode'],
  resetAuthorization: ['appAccountManager', 'resetAuthorization'],
  resetAuthorizations: ['appAccountManager', 'resetAuthorizations'],
  resetLoginEmail: ['appAccountManager', 'resetLoginEmail'],
  resetWebAuthorization: ['appSeamlessLoginManager', 'resetWebAuthorization'],
  resetWebAuthorizations: ['appSeamlessLoginManager', 'resetWebAuthorizations'],
  saveRingtone: ['appAccountManager', 'saveRingtone'],
  sendSignInCode: ['appAccountManager', 'sendSignInCode'],
  sendVerifyEmailCode: ['appAccountManager', 'sendVerifyEmailCode'],
  setAuthorizationTTL: ['appAccountManager', 'setAuthorizationTTL'],
  setContactSignUpNotification: ['appNotificationsManager', 'setContactSignUpNotification'],
  setPasskeyLoginBaseDcId: ['appAccountManager', 'setPasskeyLoginBaseDcId'],
  setReactionsNotifySettings: ['appNotificationsManager', 'setReactionsNotifySettings'],
  signUp: ['appAccountManager', 'signUp'],
  startExportSession: ['appExportManager', 'initTakeoutSession'],
  updateColor: ['appAccountManager', 'updateColor'],
  updateNotifySettings: ['appNotificationsManager', 'updateNotifySettings'],
  uploadRingtone: ['appAccountManager', 'uploadRingtone'],
  verifyEmail: ['appAccountManager', 'verifyEmail']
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
