import {createManagerService, invokeTelegramManager} from '../transport';

function browserSettings(settings) {
  const exceptions = (entries, external) => entries.map(({domain, url}) => ({domain, url, external}));
  return {
    openExternalBrowser: !!settings.pFlags.open_external_browser,
    displayCloseButton: !!settings.pFlags.display_close_button,
    exceptions: [...exceptions(settings.external_exceptions, true), ...exceptions(settings.inapp_exceptions, false)]
  };
}

export const accountBindings = Object.freeze({
  getNotificationExceptions: ['appNotificationsManager', 'getNotifyExceptions', () => [{compareSound: true, compareStories: true}]],
  resetNotifications: ['appNotificationsManager', 'resetNotifySettings'],
  explainLink: ['appAccountManager', 'getDeepLinkInfo', undefined, (info) =>
    info._ === 'help.deepLinkInfo' ? {
      message: info.message,
      entities: info.entities,
      updateRequired: !!info.pFlags.update_app
    } : undefined],
  dismissPromotedChat: ['appPromoManager', 'hidePromoData'],
  getBrowserSettings: ['appAccountManager', 'getWebBrowserSettings', undefined, browserSettings],
  updateBrowserSettings: ['appAccountManager', 'updateWebBrowserSettings', undefined, browserSettings],
  setBrowserException: ['appAccountManager', 'toggleWebBrowserSettingsException',
    (url, external) => [url, external === undefined ? {delete: true} : {openExternalBrowser: external}], browserSettings],
  clearBrowserExceptions: ['appAccountManager', 'deleteWebBrowserSettingsExceptions', undefined, browserSettings],
  getAdsEnabled: ['appAccountManager', 'getAdsEnabled'],
  setAdsEnabled: ['appAccountManager', 'toggleSponsoredMessages'],
  acceptUrlAuth: ['appSeamlessLoginManager', 'acceptUrlAuth', ({url, peerId, messageId, buttonId, allowWrite}) => [url, peerId, messageId, buttonId, allowWrite]],
  updateSessionSettings: ['appAccountManager', 'changeAuthorizationSettings'],
  confirmSession: ['appAccountManager', 'confirmUnconfirmedAuthorization'],
  declineUrlAuth: ['appSeamlessLoginManager', 'declineUrlAuth'],
  deleteAccount: ['appAccountManager', 'deleteAccount'],
  deletePasskey: ['appAccountManager', 'deletePasskey'],
  dismissSuggestion: ['appPromoManager', 'dismissSuggestion'],
  finishExport: ['appExportManager', 'finishTakeoutSession'],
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
  getRestrictedChannelEmojiStatuses: ['appAccountManager', 'getChannelRestrictedStatusEmojis', undefined, (emojiList) => emojiList.document_id || []],
  getContactBirthdays: ['appPromoManager', 'getContactBirthdays'],
  getContactJoinedNotify: ['appNotificationsManager', 'getContactSignUpNotification'],
  getExportHistory: ['appExportManager', 'getTakeoutHistory'],
  getExportRanges: ['appExportManager', 'getSplitRanges', ({force, ...rest} = {}) => [{...rest, overwrite: force}]],
  getDefaultNotifySettings: ['appNotificationsManager', 'getNotifyPeerTypeSettings'],
  getNotifySettings: ['appNotificationsManager', 'getNotifySettings'],
  getPasskeys: ['appAccountManager', 'getPasskeys'],
  getPromoData: ['appPromoManager', 'getPromoData'],
  getReactionsNotifySettings: ['appNotificationsManager', 'getReactionsNotifySettings'],
  getSavedRingtones: ['appAccountManager', 'getSavedRingtones'],
  getSuggestedLanguage: ['appAccountManager', 'getSuggestedLanguageCode'],
  getUnconfirmedSessions: ['appAccountManager', 'getUnconfirmedAuthorizations'],
  getWebSessions: ['appSeamlessLoginManager', 'getWebAuthorizations'],
  beginPasskeyRegistration: ['appAccountManager', 'initPasskeyRegistration'],
  isPeerMuted: ['appNotificationsManager', 'isPeerLocalMuted'],
  finishPasskeyRegistration: ['appAccountManager', 'registerPasskey'],
  requestUrlAuth: ['appSeamlessLoginManager', 'requestUrlAuth', ({url, peerId, messageId, buttonId}) => [url, peerId, messageId, buttonId]],
  terminateSession: ['appAccountManager', 'resetAuthorization'],
  terminateOtherSessions: ['appAccountManager', 'resetAuthorizations'],
  terminateWebSession: ['appSeamlessLoginManager', 'resetWebAuthorization'],
  terminateAllWebSessions: ['appSeamlessLoginManager', 'resetWebAuthorizations'],
  setRingtoneSaved: ['appAccountManager', 'setRingtoneSaved', ({document, saved}) => [document, saved]],
  sendVerifyEmailCode: ['appAccountManager', 'sendVerifyEmailCode'],
  setSessionTtlDays: ['appAccountManager', 'setAuthorizationTTL'],
  setContactSignUpNotification: ['appNotificationsManager', 'setContactSignUpNotification'],
  setReactionsNotifySettings: ['appNotificationsManager', 'setReactionsNotifySettings'],
  updateAccentColor: ['appAccountManager', 'updateColor', ({colorId, ...rest}) => [{...rest, color: colorId}]],
  updateNotifySettings: ['appNotificationsManager', 'updateNotifySettings'],
  uploadRingtone: ['appAccountManager', 'uploadRingtone'],
  verifyEmail: ['appAccountManager', 'verifyEmail'],
  getPeerColors: ['apiManager', 'getPeerColors'],
  setThemeParams: ['apiManager', 'setThemeParams']
});

export function createAccountService(context) {
  return {
    ...createManagerService(accountBindings, context),
    async startExport(options) {
      try {
        return await invokeTelegramManager('appExportManager', 'initTakeoutSession', [options], context);
      } catch(error) {
        const delay = /^TAKEOUT_INIT_DELAY_(\d+)$/.exec(error.type);
        if(!delay) throw error;
        throw Object.assign(new Error('Export unavailable'), {retryAfterSeconds: Number(delay[1])});
      }
    }
  };
}
