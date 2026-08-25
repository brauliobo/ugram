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

export function createEmailSetupController(accountManager, purpose) {
  return {
    async send(email) {
      await accountManager.sendVerifyEmailCode(purpose, email);
      return {
        _: 'account.sentEmailCode',
        email_pattern: email,
        length: 6
      };
    },
    verify(code) {
      return accountManager.verifyEmail(purpose, {
        _: 'emailVerificationCode',
        code
      });
    }
  };
}
