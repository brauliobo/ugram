import {AuthErrorKind} from '@backend/contract/auth';

export function mapTelegramAuthError(error) {
  const rawType = String((error && error.type) || error || 'UNKNOWN');
  const messageKey = rawType !== 'UNKNOWN' ? rawType : undefined;
  const flood = rawType.match(/^FLOOD_WAIT_(\d+)/);
  if(flood) {
    return Object.freeze({kind: AuthErrorKind.FLOOD_WAIT, waitTime: +flood[1], messageKey});
  }
  const confirmWait = rawType.match(/^2FA_CONFIRM_WAIT_(\d+)/);
  if(confirmWait) {
    return Object.freeze({kind: AuthErrorKind.RESET_WAIT, waitTime: +confirmWait[1], messageKey});
  }
  if(rawType.includes('TASK_ALREADY_EXISTS')) {
    return Object.freeze({kind: AuthErrorKind.RESET_EMAIL_NEED_PREMIUM, messageKey});
  }
  const withKey = (kind) => Object.freeze({kind, ...(messageKey && {messageKey})});
  switch(rawType) {
    case 'PHONE_NUMBER_INVALID':
      return withKey(AuthErrorKind.INVALID_IDENTIFIER);
    case 'PHONE_NUMBER_FLOOD':
      return withKey(AuthErrorKind.PHONE_FLOOD);
    case 'PHONE_NUMBER_BANNED':
      return withKey(AuthErrorKind.PHONE_BANNED);
    case 'UPDATE_APP_TO_LOGIN':
      return withKey(AuthErrorKind.APP_OUTDATED);
    case 'SEND_CODE_UNAVAILABLE':
      return withKey(AuthErrorKind.RESEND_UNAVAILABLE);
    case 'PHONE_CODE_EXPIRED':
      return withKey(AuthErrorKind.CODE_EXPIRED);
    case 'PHONE_CODE_EMPTY':
    case 'PHONE_CODE_INVALID':
    case 'CODE_INVALID':
      return withKey(AuthErrorKind.INVALID_CODE);
    case 'PASSWORD_HASH_INVALID':
      return withKey(AuthErrorKind.INVALID_PASSWORD);
    case 'PASSWORD_RECOVERY_NA':
      return withKey(AuthErrorKind.RECOVERY_UNAVAILABLE);
    case '2FA_RECENT_CONFIRM':
      return withKey(AuthErrorKind.RESET_RECENT_CONFIRM);
    case 'PASSKEY_CREDENTIAL_NOT_FOUND':
      return withKey(AuthErrorKind.PASSKEY_NOT_FOUND);
    default:
      return withKey(AuthErrorKind.GENERIC);
  }
}
