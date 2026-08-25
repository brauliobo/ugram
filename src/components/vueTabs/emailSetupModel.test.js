import {describe, expect, it, vi} from 'vitest';
import {createEmailSetupController, getEmailCodeError, getEmailSetupError} from '@components/vueTabs/emailSetupModel';

describe('email setup model', () => {
  it('sends and verifies login-change email through the account manager', async() => {
    const accountManager = {
      sendVerifyEmailCode: vi.fn(async() => true),
      verifyEmail: vi.fn(async() => true)
    };
    const purpose = {_: 'emailVerifyPurposeLoginChange'};
    const controller = createEmailSetupController(accountManager, purpose);

    await expect(controller.send('person@example.com')).resolves.toEqual({
      _: 'account.sentEmailCode',
      email_pattern: 'person@example.com',
      length: 6
    });
    await controller.verify('123456');

    expect(accountManager.sendVerifyEmailCode).toHaveBeenCalledWith(purpose, 'person@example.com');
    expect(accountManager.verifyEmail).toHaveBeenCalledWith(purpose, {
      _: 'emailVerificationCode',
      code: '123456'
    });
  });

  it('maps every server validation state without fallback manager calls', () => {
    expect(getEmailSetupError({type: 'EMAIL_INVALID'})).toBe('EmailSetup.InvalidEmail');
    expect(getEmailSetupError({type: 'EMAIL_NOT_ALLOWED'})).toBe('EmailSetup.BadEmail');
    expect(getEmailSetupError({type: 'OTHER'})).toBe('Error.AnError');
    expect(getEmailCodeError({type: 'EMAIL_VERIFY_EXPIRED'})).toBe('expired');
    expect(getEmailCodeError({type: 'CODE_INVALID'})).toBe('EmailSetup.WrongCode');
    expect(getEmailCodeError({type: 'OTHER'})).toBe('Error.AnError');
  });
});
