import {command, defineDomainContract, query, subscribe} from './declare';

export const AuthStepKind = Object.freeze({
  IDENTIFIER: 'identifier',
  PAYMENT: 'payment',
  CODE: 'code',
  PASSWORD: 'password',
  QR: 'qr',
  PASSKEY: 'passkey',
  EXTERNAL: 'external',
  SIGNUP: 'signup',
  TOKEN: 'token',
  AUTHENTICATED: 'authenticated'
});

export const AuthMethod = Object.freeze({
  IDENTIFIER: 'identifier',
  PHONE: 'phone',
  QR: 'qr',
  PASSKEY: 'passkey',
  TOKEN: 'token',
  EXTERNAL: 'external',
  PASSWORD: 'password',
  SIGNUP: 'signup',
  EMAIL_RECOVER: 'emailRecover'
});

export const AuthAction = Object.freeze({
  RESEND: 'resend',
  CANCEL: 'cancel',
  REPORT_MISSING: 'reportMissing',
  RESET_EMAIL: 'resetEmail',
  RECOVER: 'recover',
  DELETE_ACCOUNT: 'deleteAccount',
  BACK_TO_PASSWORD: 'backToPassword',
  REFRESH: 'refresh',
  PREPARE_PASSKEY: 'preparePasskey'
});

export const AuthCodeDelivery = Object.freeze({
  SMS: 'sms',
  APP: 'app',
  CALL: 'call',
  EMAIL: 'email',
  EXTERNAL_LINK: 'externalLink',
  UNKNOWN: 'unknown'
});

export const AuthErrorKind = Object.freeze({
  INVALID_IDENTIFIER: 'invalidIdentifier',
  IDENTIFIER_OCCUPIED: 'identifierOccupied',
  INVALID_FIRST_NAME: 'invalidFirstName',
  INVALID_LAST_NAME: 'invalidLastName',
  INVALID_CODE: 'invalidCode',
  CODE_EXPIRED: 'codeExpired',
  INVALID_PASSWORD: 'invalidPassword',
  FLOOD_WAIT: 'floodWait',
  PHONE_FLOOD: 'phoneFlood',
  PHONE_BANNED: 'phoneBanned',
  APP_OUTDATED: 'appOutdated',
  RESEND_UNAVAILABLE: 'resendUnavailable',
  RECOVERY_UNAVAILABLE: 'recoveryUnavailable',
  RESET_WAIT: 'resetWait',
  RESET_RECENT_CONFIRM: 'resetRecentConfirm',
  RESET_EMAIL_NEED_PREMIUM: 'resetEmailNeedPremium',
  PASSKEY_NOT_FOUND: 'passkeyNotFound',
  PASSKEY_ERROR: 'passkeyError',
  ACCOUNT_ALREADY_LOGGED_IN: 'accountAlreadyLoggedIn',
  GENERIC: 'generic'
});

/**
 * Code steps include `deliveryLabel` (provider-supplied display text) only when
 * `delivery === AuthCodeDelivery.UNKNOWN`; UI may render it directly and must never compare it.
 */
export const authContract = defineDomainContract({
  domain: 'auth',
  methods: {
    getStep: query({feature: 'core', returns: 'AuthStep'}),
    start: command({feature: 'core', params: ['{method, params?}'], returns: 'AuthStep'}),
    submit: command({feature: 'core', params: ['{stepId, payload}'], returns: 'AuthStep'}),
    requestAction: command({feature: 'core', params: ['{stepId, action, payload?}'], returns: 'AuthStep'}),
    subscribe: subscribe({feature: 'core', params: ['listener'], returns: 'Unsubscribe'})
  }
});
