import {BackendErrorKind} from '@backend/model';
import backend from '@backend';

export function getEmailSetupError(error) {
  const kind = backend.model.error.kind(error);
  if(kind === BackendErrorKind.INVALID_EMAIL) return 'EmailSetup.InvalidEmail';
  if(kind === BackendErrorKind.EMAIL_RESTRICTED) return 'EmailSetup.BadEmail';
  return 'Error.AnError';
}

export function getEmailCodeError(error) {
  const kind = backend.model.error.kind(error);
  if(kind === BackendErrorKind.CODE_EXPIRED) return 'expired';
  if(kind === BackendErrorKind.INVALID_CODE) return 'EmailSetup.WrongCode';
  return 'Error.AnError';
}

export function createEmailSetupController(purpose) {
  return {
    send(email) {
      return backend.account.sendVerifyEmailCode(purpose, email);
    },
    verify(code) {
      return backend.account.verifyEmail(
        purpose,
        backend.model.input.emailVerificationCode(code)
      );
    }
  };
}
