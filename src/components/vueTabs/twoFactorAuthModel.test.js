var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { describe, expect, it, vi } from 'vitest';
import { createForgotPasswordController, createTwoFactorEmailConfirmationController, createTwoFactorEmailController, createTwoFactorPasswordController, getForgotPasswordViewState, getTwoFactorConfirmationLength, isTwoFactorPasswordNew, validateTwoFactorCode, validateTwoFactorEmail, validateTwoFactorHint, validateTwoFactorPasswordConfirmation } from '@components/vueTabs/twoFactorAuthModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
function state(overrides = {}) {
    return Object.assign({ _: 'account.password', pFlags: { has_password: false, has_recovery: false }, hint: '', pending_reset_date: undefined }, overrides);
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
        openSet: vi.fn(() => __awaiter(this, void 0, void 0, function* () { })),
        openMain: vi.fn(() => __awaiter(this, void 0, void 0, function* () { })),
        openEnterPassword: vi.fn(() => __awaiter(this, void 0, void 0, function* () { })),
        openReEnterPassword: vi.fn(() => __awaiter(this, void 0, void 0, function* () { })),
        openHint: vi.fn(() => __awaiter(this, void 0, void 0, function* () { })),
        openEmail: vi.fn(() => __awaiter(this, void 0, void 0, function* () { })),
        openEmailConfirmation: vi.fn(() => __awaiter(this, void 0, void 0, function* () { })),
        removeFromHistory: vi.fn(() => __awaiter(this, void 0, void 0, function* () { })),
        sliceToSettings: vi.fn(() => __awaiter(this, void 0, void 0, function* () { })),
        sliceToPrivacy: vi.fn(() => __awaiter(this, void 0, void 0, function* () { })),
        sliceToEmail: vi.fn(() => __awaiter(this, void 0, void 0, function* () { }))
    };
}
function managers(overrides = {}) {
    return ((__m) => { mockBackend({privacy: {...__m.passwordManager, ...(__m.passwordManager?.check ? {checkPassword: __m.passwordManager.check} : {}), ...(__m.passwordManager?.getInputCheckPassword ? {buildPasswordCheck: __m.passwordManager.getInputCheckPassword} : {}), ...(__m.passwordManager?.getState ? {getPasswordState: __m.passwordManager.getState} : {}), ...(__m.passwordManager?.requestRecovery ? {requestPasswordRecovery: __m.passwordManager.requestRecovery} : {}), ...(__m.passwordManager?.updateSettings ? {updatePasswordSettings: __m.passwordManager.updateSettings} : {})}}); return __m; })({
        passwordManager: Object.assign({ getState: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return state(); })), updateSettings: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return true; })), check: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({ _: 'auth.authorization' }); })), confirmPasswordEmail: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return true; })), confirmPasswordResetEmail: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({ _: 'auth.authorization' }); })), requestRecovery: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({ email_pattern: 'r***@example.com' }); })), resendPasswordEmail: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return true; })), cancelPasswordEmail: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return true; })), resetPassword: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({ _: 'account.resetPasswordOk' }); })), declinePasswordReset: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return true; })) }, overrides)
    });
}
describe('two-factor auth model', () => {
    it('validates password, hint, email, code, and confirmation payloads', () => {
        expect(isTwoFactorPasswordNew(state(), undefined)).toBe(true);
        expect(isTwoFactorPasswordNew(state({ pFlags: { has_password: true } }), 'current')).toBe(true);
        expect(validateTwoFactorPasswordConfirmation('new-password', 'new-password')).toBe(true);
        expect(validateTwoFactorPasswordConfirmation('new-password', 'different')).toBe(false);
        expect(validateTwoFactorHint('', 'password')).toBe(true);
        expect(validateTwoFactorHint('password', 'password')).toBe(false);
        expect(validateTwoFactorEmail('person@example.com')).toBe(true);
        expect(validateTwoFactorEmail('not-an-email')).toBe(false);
        expect(validateTwoFactorCode('123456', 6)).toBe(true);
        expect(validateTwoFactorCode('12x456', 6)).toBe(false);
        expect(getTwoFactorConfirmationLength({ type: 'EMAIL_UNCONFIRMED_8' })).toBe(8);
    });
    it('keeps current-password authorization and new-password navigation in the controller', () => __awaiter(void 0, void 0, void 0, function* () {
        const currentTab = tab();
        const currentNavigation = navigation();
        const currentManagers = managers();
        const controller = createTwoFactorPasswordController({
            tab: currentTab,
            managers: currentManagers,
            navigation: currentNavigation
        });
        yield expect(controller.checkCurrentPassword('current', state({ pFlags: { has_password: true } }))).resolves.toMatchObject({
            status: 'authorized'
        });
        expect(currentNavigation.openMain).toHaveBeenCalledWith(expect.objectContaining({ plainPassword: 'current' }));
        expect(currentNavigation.removeFromHistory).toHaveBeenCalledWith(currentTab);
        const newTab = tab();
        const newNavigation = navigation();
        const newController = createTwoFactorPasswordController({
            tab: newTab,
            managers: managers(),
            navigation: newNavigation
        });
        expect(newController.openNewPassword('new', { state: state() })).toBe(true);
        expect(newNavigation.openReEnterPassword).toHaveBeenCalledWith(expect.objectContaining({ newPassword: 'new' }));
    }));
    it('routes an unconfirmed recovery email to the code screen', () => __awaiter(void 0, void 0, void 0, function* () {
        const currentNavigation = navigation();
        const currentManagers = managers({
            updateSettings: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () {
                throw { type: 'EMAIL_UNCONFIRMED_7' };
            }))
        });
        const currentState = state();
        const controller = createTwoFactorEmailController({
            tab: tab(),
            managers: currentManagers,
            navigation: currentNavigation,
            payload: {
                state: currentState,
                plainPassword: 'current',
                newPassword: 'new',
                hint: 'hint',
                justSetPasssword: true
            }
        });
        yield expect(controller.save('person@example.com')).resolves.toMatchObject({
            status: 'confirmation',
            length: 7
        });
        expect(currentNavigation.openEmailConfirmation).toHaveBeenCalledWith(expect.objectContaining({
            email: 'person@example.com',
            length: 7,
            justSetPasssword: true
        }));
    }));
    it('maps confirmation errors and completes a confirmed email flow', () => __awaiter(void 0, void 0, void 0, function* () {
        const currentNavigation = navigation();
        const currentManagers = managers({
            confirmPasswordEmail: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () {
                throw { type: 'EMAIL_HASH_EXPIRED' };
            }))
        });
        const controller = createTwoFactorEmailConfirmationController({
            tab: tab(),
            managers: currentManagers,
            navigation: currentNavigation,
            payload: { state: state(), email: 'person@example.com', length: 6 }
        });
        yield expect(controller.confirm('123456')).resolves.toMatchObject({ status: 'expired' });
        const successNavigation = navigation();
        const successController = createTwoFactorEmailConfirmationController({
            tab: tab(),
            managers: managers(),
            navigation: successNavigation,
            payload: { state: state(), email: 'person@example.com', length: 6, justSetPasssword: true }
        });
        yield expect(successController.confirm('123456')).resolves.toMatchObject({ status: 'confirmed' });
        expect(successNavigation.openSet).toHaveBeenCalledWith({ messageFor: 'password' });
    }));
    it('keeps recovery-reset state and routes the password-reset code', () => __awaiter(void 0, void 0, void 0, function* () {
        const currentState = state({ pFlags: { has_password: true, has_recovery: true } });
        const currentNavigation = navigation();
        const currentManagers = managers();
        const controller = createForgotPasswordController({
            tab: tab(),
            state: currentState,
            managers: currentManagers,
            navigation: currentNavigation,
            forEmail: false,
            allowReset: true,
            confirmReset: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; })),
            onToast: vi.fn(),
            now: () => 100
        });
        expect(getForgotPasswordViewState(currentState, false, 100)).toEqual({ mode: 'forgot' });
        yield expect(controller.reset()).resolves.toBe(true);
        expect(currentManagers.passwordManager.requestRecovery).toHaveBeenCalled();
        expect(currentNavigation.openEmailConfirmation).toHaveBeenCalledWith(expect.objectContaining({
            forPasswordReset: true,
            length: 6
        }));
    }));
});
