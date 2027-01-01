import base64ToBytes from '@helpers/string/base64ToBytes';
import {createManagerService, invokeTelegramManager} from '../transport';

import {mapDelivery} from './auth/code';
import {mapTelegramAuthError} from './auth/errors';

function premiumEvent(action, data) {
  return [[{_: 'inputAppEvent', time: Date.now() / 1000, type: 'premium.promo_screen_' + action, peer: 0, data}]];
}

function termsUpdate({expires, terms_of_service: terms}) {
  return {
    expires,
    terms: terms && {id: terms.id.data, text: terms.text, entities: terms.entities, minimumAge: terms.min_age_confirm}
  };
}

function phoneChallenge(result) {
  return {
    challenge: result.phone_code_hash,
    length: result.type.length,
    delivery: mapDelivery(result.type),
    canResend: !!result.next_type,
    resendAt: Date.now() + (result.timeout || 0) * 1000
  };
}

function browserSettings(settings) {
  const exceptions = (entries, external) => entries.map(({domain, url}) => ({domain, url, external}));
  return {
    openExternalBrowser: !!settings.pFlags.open_external_browser,
    displayCloseButton: !!settings.pFlags.display_close_button,
    exceptions: [...exceptions(settings.external_exceptions, true), ...exceptions(settings.inapp_exceptions, false)]
  };
}

export const accountBindings = Object.freeze({
  getInactivityDays: ['appAccountManager', 'getAccountTTL', undefined, ({days}) => days],
  setInactivityDays: ['appAccountManager', 'setAccountTTL'],
  getSupportPeer: ['appAccountManager', 'getSupport', undefined, ({user}) => user.id.toPeerId()],
  startPhoneChange: ['appAccountManager', 'sendChangePhoneCode', undefined, phoneChallenge],
  startPhoneConfirmation: ['appAccountManager', 'sendConfirmPhoneCode', undefined, phoneChallenge],
  resendPhoneCode: ['appAccountManager', 'resendSignInCode', undefined, phoneChallenge],
  changePhone: ['appAccountManager', 'changePhone', ({phone, challenge, code}) => [phone, challenge, code]],
  confirmPhone: ['appAccountManager', 'confirmPhone'],
  linkDevice: ['appAccountManager', 'acceptLoginToken', (token) => [base64ToBytes(token)]],
  checkLoginMatch: ['appSeamlessLoginManager', 'checkUrlAuthMatchCode'],
  getTermsUpdate: ['appAccountManager', 'getTermsOfServiceUpdate', undefined, termsUpdate],
  acceptTerms: ['appAccountManager', 'acceptTermsOfService', (id) => [{_: 'dataJSON', data: id}]],
  invalidateSharedCodes: ['appAccountManager', 'invalidateSignInCodes'],
  recordPremiumView: ['appAccountManager', 'saveAppLog', (order) => premiumEvent('show', {
    _: 'jsonObject',
    value: [
      {_: 'jsonObjectValue', key: 'source', value: {_: 'jsonString', value: 'settings'}},
      {_: 'jsonObjectValue', key: 'premium_promo_order', value: {_: 'jsonArray', value: order.map((value) => ({_: 'jsonString', value}))}}
    ]
  })],
  recordPremiumSelection: ['appAccountManager', 'saveAppLog', () => premiumEvent('accept', {_: 'jsonNull'})],
  setNotificationLockDelay: ['appAccountManager', 'updateDeviceLocked'],
  getFormerChats: [
    'appExportManager', 'getLeftChannels', undefined,
    ({chats, count}) => ({items: chats, done: count === undefined || !chats.length})
  ],
  getExportGroups: ['appExportManager', 'getChatsByIds', (ids) => [ids.map((id) => id.toChatId())], (result) => result.chats],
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
  acceptUrlAuth: ['appSeamlessLoginManager', 'acceptUrlAuth', ({url, peerId, messageId, buttonId, allowWrite, matchCode}) => [url, peerId, messageId, buttonId, allowWrite, matchCode]],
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
  getProfilePhotoEmojis: ['appAccountManager', 'getDefaultProfilePhotoEmojis', undefined, (list) => list.document_id],
  getGroupPhotoEmojis: ['appAccountManager', 'getDefaultGroupPhotoEmojis', undefined, (list) => list.document_id],
  getBackgroundEmojis: ['appAccountManager', 'getDefaultBackgroundEmojis', undefined, (list) => list.document_id],
  getChannelEmojiStatuses: ['appAccountManager', 'getChannelDefaultEmojiStatuses'],
  getRestrictedChannelEmojiStatuses: ['appAccountManager', 'getChannelRestrictedStatusEmojis', undefined, (emojiList) => emojiList.document_id || []],
  getContactBirthdays: ['appPromoManager', 'getContactBirthdays'],
  getContactJoinedNotify: ['appNotificationsManager', 'getContactSignUpNotification'],
  getExportContacts: ['appExportManager', 'getSavedContacts', undefined, (contacts) => contacts.map((contact) => ({
    firstName: contact.first_name,
    lastName: contact.last_name,
    phoneNumber: contact.phone,
    date: new Date(contact.date * 1000).toISOString()
  }))],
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
  const service = createManagerService(accountBindings, context);
  for(const name of ['startPhoneChange', 'startPhoneConfirmation', 'resendPhoneCode', 'changePhone', 'confirmPhone']) {
    const request = service[name];
    service[name] = (...args) => request(...args).catch((error) => {
      throw mapTelegramAuthError(error);
    });
  }
  return {
    ...service,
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
