import backend from '@backend';

export function getEmailSetupError(error) {
  if(error.type === 'EMAIL_INVALID') return 'EmailSetup.InvalidEmail';
  if(error.type === 'EMAIL_NOT_ALLOWED') return 'EmailSetup.BadEmail';
  return 'Error.AnError';
}

export function getEmailCodeError(error) {
  if(error.type === 'EMAIL_VERIFY_EXPIRED') return 'expired';
  if(error.type === 'CODE_INVALID') return 'EmailSetup.WrongCode';
  return 'Error.AnError';
}

export function createEmailSetupController(purpose) {
  return {
    async send(email) {
      await backend.account.sendVerifyEmailCode(purpose, email);
      return backend.model.auth.createSentEmailCode({
        emailPattern: email,
        length: 6
      });
    },
    verify(code) {
      return backend.account.verifyEmail(
        purpose,
        backend.model.input.emailVerificationCode(code)
      );
    }
  };
}
