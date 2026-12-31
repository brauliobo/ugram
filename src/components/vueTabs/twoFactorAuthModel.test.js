import {describe, expect, it, vi} from 'vitest';
import {
  createForgotPasswordController,
  createTwoFactorEmailConfirmationController,
  createTwoFactorEmailController,
  createTwoFactorPasswordController,
  getForgotPasswordViewState,
  getTwoFactorConfirmationLength,
  isTwoFactorPasswordNew,
  validateTwoFactorCode,
  validateTwoFactorEmail,
  validateTwoFactorHint,
  validateTwoFactorPasswordConfirmation
} from '@components/vueTabs/twoFactorAuthModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function state(overrides = {}) {
  return {
    _: 'account.password',
    pFlags: {has_password: false, has_recovery: false},
    hint: '',
    pending_reset_date: undefined,
    ...overrides
  };
}

function tab() {
  return {
    header: document.createElement('div'),
    container: document.createElement('div'),
    close: vi.fn(() => true),
    setConfirmationGuard: vi.fn()
  };
}

function navigation() {
  return {
    openSet: vi.fn(async() => {}),
    openMain: vi.fn(async() => {}),
    openEnterPassword: vi.fn(async() => {}),
    openReEnterPassword: vi.fn(async() => {}),
    openHint: vi.fn(async() => {}),
    openEmail: vi.fn(async() => {}),
    openEmailConfirmation: vi.fn(async() => {}),
    removeFromHistory: vi.fn(async() => {}),
    sliceToSettings: vi.fn(async() => {}),
    sliceToPrivacy: vi.fn(async() => {}),
    sliceToEmail: vi.fn(async() => {})
  };
}

function setupPrivacy(overrides = {}) {
  const privacy = {
    getPasswordState: vi.fn(async() => state()),
    updatePasswordSettings: vi.fn(async() => true),
    checkPassword: vi.fn(async() => ({_: 'auth.authorization'})),
    confirmPasswordEmail: vi.fn(async() => true),
    confirmPasswordResetEmail: vi.fn(async() => ({_: 'auth.authorization'})),
    requestPasswordRecovery: vi.fn(async() => ({email_pattern: 'r***@example.com'})),
    resendPasswordEmail: vi.fn(async() => true),
    cancelPasswordEmail: vi.fn(async() => true),
    resetPassword: vi.fn(async() => ({_: 'account.resetPasswordOk'})),
    declinePasswordReset: vi.fn(async() => true),
    ...overrides
  };
  mockBackend({privacy});
  return privacy;
}

describe('two-factor auth model', () => {
  it('validates password, hint, email, code, and confirmation payloads', () => {
    expect(isTwoFactorPasswordNew(state(), undefined)).toBe(true);
    expect(isTwoFactorPasswordNew(state({pFlags: {has_password: true}}), 'current')).toBe(true);
    expect(validateTwoFactorPasswordConfirmation('new-password', 'new-password')).toBe(true);
    expect(validateTwoFactorPasswordConfirmation('new-password', 'different')).toBe(false);
    expect(validateTwoFactorHint('', 'password')).toBe(true);
    expect(validateTwoFactorHint('password', 'password')).toBe(false);
    expect(validateTwoFactorEmail('person@example.com')).toBe(true);
    expect(validateTwoFactorEmail('not-an-email')).toBe(false);
    expect(validateTwoFactorCode('123456', 6)).toBe(true);
    expect(validateTwoFactorCode('12x456', 6)).toBe(false);
    expect(getTwoFactorConfirmationLength({type: 'EMAIL_UNCONFIRMED_8'})).toBe(8);
  });

  it('keeps current-password authorization and new-password navigation in the controller', async() => {
    const currentTab = tab();
    const currentNavigation = navigation();
    setupPrivacy();
    const controller = createTwoFactorPasswordController({
      tab: currentTab,
      navigation: currentNavigation
    });
    await expect(controller.checkCurrentPassword('current', state({pFlags: {has_password: true}}))).resolves.toMatchObject({
      status: 'authorized'
    });
    expect(currentNavigation.openMain).toHaveBeenCalledWith(expect.objectContaining({plainPassword: 'current'}));
    expect(currentNavigation.removeFromHistory).toHaveBeenCalledWith(currentTab);

    const newTab = tab();
    const newNavigation = navigation();
    setupPrivacy();
    const newController = createTwoFactorPasswordController({
      tab: newTab,
      navigation: newNavigation
    });
    expect(newController.openNewPassword('new', {state: state()})).toBe(true);
    expect(newNavigation.openReEnterPassword).toHaveBeenCalledWith(expect.objectContaining({newPassword: 'new'}));
  });

  it('routes an unconfirmed recovery email to the code screen', async() => {
    const currentNavigation = navigation();
    setupPrivacy({
      updatePasswordSettings: vi.fn(async() => {
        throw {type: 'EMAIL_UNCONFIRMED_7'};
      })
    });
    const currentState = state();
    const controller = createTwoFactorEmailController({
      tab: tab(),
      navigation: currentNavigation,
      payload: {
        state: currentState,
        plainPassword: 'current',
        newPassword: 'new',
        hint: 'hint',
        justSetPasssword: true
      }
    });
    await expect(controller.save('person@example.com')).resolves.toMatchObject({
      status: 'confirmation',
      length: 7
    });
    expect(currentNavigation.openEmailConfirmation).toHaveBeenCalledWith(expect.objectContaining({
      email: 'person@example.com',
      length: 7,
      justSetPasssword: true
    }));
  });

  it('maps confirmation errors and completes a confirmed email flow', async() => {
    const currentNavigation = navigation();
    setupPrivacy({
      confirmPasswordEmail: vi.fn(async() => {
        throw {type: 'EMAIL_HASH_EXPIRED'};
      })
    });
    const controller = createTwoFactorEmailConfirmationController({
      tab: tab(),
      navigation: currentNavigation,
      payload: {state: state(), email: 'person@example.com', length: 6}
    });
    await expect(controller.confirm('123456')).resolves.toMatchObject({status: 'expired'});

    const successNavigation = navigation();
    setupPrivacy();
    const successController = createTwoFactorEmailConfirmationController({
      tab: tab(),
      navigation: successNavigation,
      payload: {state: state(), email: 'person@example.com', length: 6, justSetPasssword: true}
    });
    await expect(successController.confirm('123456')).resolves.toMatchObject({status: 'confirmed'});
    expect(successNavigation.openSet).toHaveBeenCalledWith({messageFor: 'password'});
  });

  it('keeps recovery-reset state and routes the password-reset code', async() => {
    const currentState = state({pFlags: {has_password: true, has_recovery: true}});
    const currentNavigation = navigation();
    const privacy = setupPrivacy();
    const controller = createForgotPasswordController({
      tab: tab(),
      state: currentState,
      navigation: currentNavigation,
      forEmail: false,
      allowReset: true,
      confirmReset: vi.fn(async() => true),
      onToast: vi.fn(),
      now: () => 100
    });
    expect(getForgotPasswordViewState(currentState, false, 100)).toEqual({mode: 'forgot'});
    await expect(controller.reset()).resolves.toBe(true);
    expect(privacy.requestPasswordRecovery).toHaveBeenCalled();
    expect(currentNavigation.openEmailConfirmation).toHaveBeenCalledWith(expect.objectContaining({
      forPasswordReset: true,
      length: 6
    }));
  });
});
