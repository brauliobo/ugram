import {AuthErrorKind} from '@backend/contract/auth';

export function mapTelegramAuthError(error) {
  const rawType = String((error && error.type) || error || 'UNKNOWN');
  const flood = rawType.match(/^FLOOD_WAIT_(\d+)/);
  if(flood) {
    return Object.freeze({kind: AuthErrorKind.FLOOD_WAIT, waitTime: +flood[1]});
  }
  const confirmWait = rawType.match(/^2FA_CONFIRM_WAIT_(\d+)/);
  if(confirmWait) {
    return Object.freeze({kind: AuthErrorKind.RESET_WAIT, waitTime: +confirmWait[1]});
  }
  if(rawType.includes('TASK_ALREADY_EXISTS')) {
    return Object.freeze({kind: AuthErrorKind.RESET_EMAIL_NEED_PREMIUM});
  }
  switch(rawType) {
    case 'PHONE_NUMBER_INVALID':
      return Object.freeze({kind: AuthErrorKind.INVALID_IDENTIFIER});
    case 'PHONE_NUMBER_OCCUPIED':
      return Object.freeze({kind: AuthErrorKind.IDENTIFIER_OCCUPIED});
    case 'FIRSTNAME_INVALID':
      return Object.freeze({kind: AuthErrorKind.INVALID_FIRST_NAME});
    case 'LASTNAME_INVALID':
      return Object.freeze({kind: AuthErrorKind.INVALID_LAST_NAME});
    case 'PHONE_NUMBER_FLOOD':
      return Object.freeze({kind: AuthErrorKind.PHONE_FLOOD});
    case 'PHONE_NUMBER_BANNED':
      return Object.freeze({kind: AuthErrorKind.PHONE_BANNED});
    case 'UPDATE_APP_TO_LOGIN':
      return Object.freeze({kind: AuthErrorKind.APP_OUTDATED});
    case 'SEND_CODE_UNAVAILABLE':
      return Object.freeze({kind: AuthErrorKind.RESEND_UNAVAILABLE});
    case 'PHONE_CODE_EXPIRED':
      return Object.freeze({kind: AuthErrorKind.CODE_EXPIRED});
    case 'PHONE_CODE_EMPTY':
    case 'PHONE_CODE_INVALID':
    case 'CODE_INVALID':
      return Object.freeze({kind: AuthErrorKind.INVALID_CODE});
    case 'PASSWORD_HASH_INVALID':
      return Object.freeze({kind: AuthErrorKind.INVALID_PASSWORD});
    case 'PASSWORD_RECOVERY_NA':
      return Object.freeze({kind: AuthErrorKind.RECOVERY_UNAVAILABLE});
    case '2FA_RECENT_CONFIRM':
      return Object.freeze({kind: AuthErrorKind.RESET_RECENT_CONFIRM});
    case 'PASSKEY_CREDENTIAL_NOT_FOUND':
      return Object.freeze({kind: AuthErrorKind.PASSKEY_NOT_FOUND});
    default:
      return Object.freeze({kind: AuthErrorKind.GENERIC});
  }
}
