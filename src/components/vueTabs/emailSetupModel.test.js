import {describe, expect, it, vi} from 'vitest';
import {createEmailSetupController, getEmailCodeError, getEmailSetupError} from '@components/vueTabs/emailSetupModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('email setup model', () => {
  it('sends and verifies login-change email through the account service', async() => {
    const sendVerifyEmailCode = vi.fn(async() => true);
    const verifyEmail = vi.fn(async() => true);
    mockBackend({
      account: {sendVerifyEmailCode, verifyEmail}
    });
    const purpose = {_: 'emailVerifyPurposeLoginChange'};
    const controller = createEmailSetupController(purpose);

    await expect(controller.send('person@example.com')).resolves.toEqual({
      _: 'account.sentEmailCode',
      email_pattern: 'person@example.com',
      length: 6
    });
    await controller.verify('123456');

    expect(sendVerifyEmailCode).toHaveBeenCalledWith(purpose, 'person@example.com');
    expect(verifyEmail).toHaveBeenCalledWith(purpose, {
      _: 'emailVerificationCode',
      code: '123456'
    });
  });

  it('maps every server validation state without fallback calls', () => {
    expect(getEmailSetupError({type: 'EMAIL_INVALID'})).toBe('EmailSetup.InvalidEmail');
    expect(getEmailSetupError({type: 'EMAIL_NOT_ALLOWED'})).toBe('EmailSetup.BadEmail');
    expect(getEmailSetupError({type: 'OTHER'})).toBe('Error.AnError');
    expect(getEmailCodeError({type: 'EMAIL_VERIFY_EXPIRED'})).toBe('expired');
    expect(getEmailCodeError({type: 'CODE_INVALID'})).toBe('EmailSetup.WrongCode');
    expect(getEmailCodeError({type: 'OTHER'})).toBe('Error.AnError');
  });
});
