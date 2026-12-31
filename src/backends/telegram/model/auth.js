import {
  AuthResultKind,
  AuthStateKind,
  LoginTokenKind,
  ResetPasswordResultKind,
  SentCodeDeliveryKind,
  SentCodeKind
} from '@backend/model/kinds.js';

const AUTH_STATE_KIND_MAP = Object.freeze({
  authStateSignIn: AuthStateKind.SIGN_IN,
  authStateSignQr: AuthStateKind.SIGN_QR,
  authStateSignImport: AuthStateKind.SIGN_IMPORT,
  authStateAuthCode: AuthStateKind.AUTH_CODE,
  authStatePassword: AuthStateKind.PASSWORD,
  authStateSignUp: AuthStateKind.SIGN_UP
});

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

const RESET_PASSWORD_MAP = Object.freeze({
  'account.resetPasswordOk': ResetPasswordResultKind.OK,
  'account.resetPasswordRequestedWait': ResetPasswordResultKind.REQUESTED_WAIT,
  'account.resetPasswordFailedWait': ResetPasswordResultKind.FAILED_WAIT
});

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
  isCountryHidden: (country) => !!country?.pFlags?.hidden
});
