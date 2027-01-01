import {
  AuthResultKind,
  AuthStateKind,
  LoginTokenKind,
  ResetPasswordResultKind,
  SentCodeDeliveryKind,
  SentCodeKind
} from '@backend/model/kinds.js';
import {attachAuthCodePhone, mapAuthCodeError} from '@appManagers/utils/authCode';
import {getInputPasskeyCredential} from '@appManagers/utils/account/getInputPasskeyResponse';
import {EMPTY_LIST, userPeerId} from './values';

const AUTH_STATE_KIND_MAP = Object.freeze({
  authStateSignIn: AuthStateKind.SIGN_IN,
  authStateSignQr: AuthStateKind.SIGN_QR,
  authStateSignImport: AuthStateKind.SIGN_IMPORT,
  authStateAuthCode: AuthStateKind.AUTH_CODE,
  authStatePassword: AuthStateKind.PASSWORD,
  authStateSignUp: AuthStateKind.SIGN_UP,
  authStateSignedIn: AuthStateKind.SIGNED_IN
});

const KIND_TO_AUTH_STATE_TL = Object.freeze(
  Object.fromEntries(Object.entries(AUTH_STATE_KIND_MAP).map(([tl, kind]) => [kind, tl]))
);

const AUTH_RESULT_KIND_MAP = Object.freeze({
  'auth.authorization': AuthResultKind.AUTHORIZED,
  'auth.authorizationSignUpRequired': AuthResultKind.SIGN_UP_REQUIRED
});

const LOGIN_TOKEN_KIND_MAP = Object.freeze({
  'auth.loginToken': LoginTokenKind.TOKEN,
  'auth.loginTokenMigrateTo': LoginTokenKind.MIGRATE,
  'auth.loginTokenSuccess': LoginTokenKind.SUCCESS
});

const SENT_CODE_KIND_MAP = Object.freeze({
  'auth.sentCode': SentCodeKind.SENT,
  'auth.sentCodeSuccess': SentCodeKind.SUCCESS
});

const SENT_CODE_DELIVERY_MAP = Object.freeze({
  'auth.sentCodeTypeApp': SentCodeDeliveryKind.APP,
  'auth.sentCodeTypeSms': SentCodeDeliveryKind.SMS,
  'auth.sentCodeTypeCall': SentCodeDeliveryKind.CALL,
  'auth.sentCodeTypeFlashCall': SentCodeDeliveryKind.FLASH_CALL,
  'auth.sentCodeTypeMissedCall': SentCodeDeliveryKind.MISSED_CALL,
  'auth.sentCodeTypeFragmentSms': SentCodeDeliveryKind.FRAGMENT_SMS,
  'auth.sentCodeTypeFirebaseSms': SentCodeDeliveryKind.FIREBASE_SMS,
  'auth.sentCodeTypeEmailCode': SentCodeDeliveryKind.EMAIL_CODE,
  'auth.sentCodeTypeSmsWord': SentCodeDeliveryKind.SMS_WORD,
  'auth.sentCodeTypeSmsPhrase': SentCodeDeliveryKind.SMS_PHRASE
});

const KIND_TO_SENT_CODE_DELIVERY_TL = Object.freeze(
  Object.fromEntries(Object.entries(SENT_CODE_DELIVERY_MAP).map(([tl, kind]) => [kind, tl]))
);

const RESET_PASSWORD_MAP = Object.freeze({
  'account.resetPasswordOk': ResetPasswordResultKind.OK,
  'account.resetPasswordRequestedWait': ResetPasswordResultKind.REQUESTED_WAIT,
  'account.resetPasswordFailedWait': ResetPasswordResultKind.FAILED_WAIT
});

function createState(kind, fields) {
  const tl = KIND_TO_AUTH_STATE_TL[kind];
  if(!tl) {
    throw new Error(`Unknown AuthStateKind: ${kind}`);
  }
  return fields ? Object.assign({_: tl}, fields) : {_: tl};
}

function createSentCode({typeKind, typeFields, phoneCodeHash, phoneNumber} = {}) {
  const typeTl = KIND_TO_SENT_CODE_DELIVERY_TL[typeKind];
  if(!typeTl) {
    throw new Error(`Unknown SentCodeDeliveryKind: ${typeKind}`);
  }
  return {
    _: 'auth.sentCode',
    type: typeFields ? Object.assign({_: typeTl}, typeFields) : {_: typeTl},
    phone_code_hash: phoneCodeHash,
    phone_number: phoneNumber
  };
}

export default Object.freeze({
  stateKind: (state) => (state && AUTH_STATE_KIND_MAP[state._]) || AuthStateKind.UNKNOWN,
  resultKind: (result) => (result && AUTH_RESULT_KIND_MAP[result._]) || AuthResultKind.UNKNOWN,
  loginTokenKind: (token) => (token && LOGIN_TOKEN_KIND_MAP[token._]) || LoginTokenKind.UNKNOWN,
  sentCodeKind: (sent) => (sent && SENT_CODE_KIND_MAP[sent._]) || SentCodeKind.UNKNOWN,
  sentCodeDeliveryKind: (type) => (type && SENT_CODE_DELIVERY_MAP[type._]) || SentCodeDeliveryKind.UNKNOWN,
  resetPasswordResultKind: (result) => (result && RESET_PASSWORD_MAP[result._]) || ResetPasswordResultKind.UNKNOWN,
  hasPassword: (passwordState) => !!passwordState?.pFlags?.has_password,
  hasRecovery: (passwordState) => !!passwordState?.pFlags?.has_recovery,
  isCurrentAuthorization: (auth) => !!auth?.pFlags?.current,
  isLanguageBeta: (lang) => !!lang?.pFlags?.beta,
  isLanguageOfficial: (lang) => !!lang?.pFlags?.official,
  isLanguageRtl: (lang) => !!lang?.pFlags?.rtl,
  isCountryHidden: (country) => !!country?.pFlags?.hidden,
  samePasswordAlgo: (a, b) => a?.current_algo?._ === b?.current_algo?._,
  createSentEmailCode: ({emailPattern, length = 6} = {}) => ({
    _: 'account.sentEmailCode',
    email_pattern: emailPattern,
    length
  }),
  createState,
  createSentCode,
  sentCodeTypeName: (type) => type?._ || 'unknown',
  resultTypeName: (result) => result?._ || 'unknown',
  attachAuthCodePhone,
  mapAuthCodeError,
  createPasskeyCredential: getInputPasskeyCredential,
  withAuthorizationCallRequestsDisabled: (authorization, disabled) => ({
    ...authorization,
    pFlags: {
      ...authorization.pFlags,
      call_requests_disabled: disabled ? true : undefined
    }
  }),
  sessionDetails: (authorization) => authorization && {
    createdAt: authorization.date_created,
    activeAt: authorization.date_active,
    deviceModel: authorization.device_model,
    systemVersion: authorization.system_version,
    appName: authorization.app_name,
    appVersion: authorization.app_version,
    callRequestsDisabled: !!authorization.pFlags?.call_requests_disabled,
    botPeerId: userPeerId(authorization.bot_id)
  },
  passkeyDetails: (passkey) => passkey && {emojiId: passkey.software_emoji_id, lastUsedAt: passkey.last_usage_date},
  passwordDetails: (state) => state && {
    pendingResetAt: state.pending_reset_date,
    unconfirmedEmailPattern: state.email_unconfirmed_pattern,
    loginEmailPattern: state.login_email_pattern
  },
  withPendingPasswordReset: (state, pendingResetAt) => ({...state, pending_reset_date: pendingResetAt}),
  sentCodeDetails: (sentCode) => sentCode && {
    nextType: sentCode.next_type,
    emailPattern: sentCode.type?.email_pattern ?? sentCode.email_pattern,
    resetAvailablePeriod: sentCode.type?.reset_available_period,
    resetPendingDate: sentCode.type?.reset_pending_date
  },
  countryDialCode: (code) => code?.country_code,
  countryLabel: (country) => country?.name || country?.default_name || '',
  countryDefaultName: (country) => country?.default_name,
  countryCodes: (country) => (country ? country.country_codes : EMPTY_LIST),
  needsCountriesRefresh: (langPack) => Boolean(langPack && !langPack.countries?.hash),
  resetPasswordDetails: (result) => result && {
    untilDate: result.until_date,
    retryDate: result.retry_date
  },
  createLangPack: ({langCode, version, fromVersion, strings, countries, localVersion}) => ({
    _: 'langPackDifference',
    lang_code: langCode,
    from_version: fromVersion,
    version,
    strings,
    countries,
    localVersion
  }),
  langPackDetails: (pack) => ({
    langCode: pack.lang_code,
    fromVersion: pack.from_version,
    version: pack.version,
    strings: pack.strings,
    countries: pack.countries,
    localVersion: pack.localVersion
  }),
  createLangPackString: (key, value) => typeof value === 'string' ?
    {_: 'langPackString', key, value} : {_: 'langPackStringPluralized', key, ...value},
  resolveLangPackString: (str, selectPluralRule) => {
    if(str._ === 'langPackString') return str.value;
    if(str._ === 'langPackStringPluralized') {
      const rule = selectPluralRule();
      return rule && (str[`${rule}_value`] || str.other_value);
    }
  },
  countryTranslation: (country) => country.name && {key: country.default_name, value: country.name}
});
