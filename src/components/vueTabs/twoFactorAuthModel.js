import matchEmail from '@lib/richTextProcessor/matchEmail';
import backend from '@backend';
import {AuthResultKind, ResetPasswordResultKind} from '@backend/model';
export function isTwoFactorPasswordNew(state, plainPassword) {
    return !backend.model.auth.hasPassword(state) || !!plainPassword;
}
export function validateTwoFactorPassword(value) {
    return value.length > 0;
}
export function validateTwoFactorPasswordConfirmation(expected, value) {
    return validateTwoFactorPassword(value) && expected === value;
}
export function validateTwoFactorHint(hint, password) {
    return !hint || hint !== password;
}
export function validateTwoFactorEmail(email) {
    const trimmed = email.trim();
    const match = matchEmail(trimmed);
    return !!match && match[0].length === trimmed.length;
}
export function validateTwoFactorCode(code, length) {
    return code.length === length && /^\d+$/.test(code);
}
export function getTwoFactorErrorType(error) {
    return typeof error === 'object' && error && 'type' in error ? String(error.type) : '';
}
export function getTwoFactorConfirmationLength(error) {
    const match = getTwoFactorErrorType(error).match(/^EMAIL_UNCONFIRMED_(\d+)$/);
    return match ? Number(match[1]) : undefined;
}
export function mountTwoFactorTab(tab, variant) {
    const classes = ['two-step-verification', ...variant.split(/\s+/).filter(Boolean)];
    tab.container.classList.add(...classes);
    return () => tab.container.classList.remove(...classes);
}
export function createTwoFactorPasswordController(options) {
    return {
        async checkCurrentPassword(value, state) {
                var _a, _b;
                if (!validateTwoFactorPassword(value))
                    return { status: 'invalid' };
                const auth = await backend.privacy.checkPassword(value, state);
                if(backend.model.auth.resultKind(auth) === AuthResultKind.AUTHORIZED) {
                    await options.navigation.openMain({ state, plainPassword: value });
                    await ((_b = (_a = options.navigation).removeFromHistory) === null || _b === void 0 ? void 0 : _b.call(_a, options.tab));
                    return { status: 'authorized', auth };
                }
                return { status: 'rejected', auth };
            },
        openNewPassword(value, payload) {
            if (!validateTwoFactorPassword(value))
                return false;
            void options.navigation.openReEnterPassword({
                state: payload.state,
                newPassword: value,
                plainPassword: payload.plainPassword
            });
            return true;
        }
    };
}
export function createTwoFactorEmailController(options) {
    const { payload } = options;
    const save = async(email) => {
        if (!validateTwoFactorEmail(email))
            return { status: 'invalid' };
        try {
            await backend.privacy.updateTwoFactorSettings({
                hint: payload.hint,
                currentPassword: payload.plainPassword,
                newPassword: payload.newPassword,
                email
            });
            await options.navigation.openSet({ messageFor: payload.justSetPasssword ? 'password' : 'email' });
            return { status: 'saved' };
        }
        catch (error) {
            const length = getTwoFactorConfirmationLength(error);
            if (length) {
                await options.navigation.openEmailConfirmation({
                    state: payload.state,
                    email,
                    length,
                    justSetPasssword: payload.justSetPasssword
                });
                return { status: 'confirmation', length };
            }
            return { status: 'error', error };
        }
    };
    const skip = async() => {
        try {
            await backend.privacy.updateTwoFactorSettings({
                hint: payload.hint,
                currentPassword: payload.plainPassword,
                newPassword: payload.newPassword,
                email: ''
            });
            await options.navigation.openSet({ messageFor: payload.justSetPasssword ? 'password' : 'email' });
            return { status: 'saved' };
        }
        catch (error) {
            return { status: 'error', error };
        }
    };
    return { save, skip };
}
export function createTwoFactorEmailConfirmationController(options) {
    const { payload } = options;
    const confirm = async(code) => {
        if (!validateTwoFactorCode(code, payload.length))
            return { status: 'invalid-input' };
        try {
            if (payload.forPasswordReset) {
                await backend.privacy.confirmPasswordResetEmail(code);
                await options.navigation.sliceToSettings(options.tab);
                options.tab.close();
            }
            else {
                await backend.privacy.confirmRecoveryEmail(code);
                await options.navigation.openSet({ messageFor: payload.justSetPasssword ? 'password' : 'email' });
            }
            return { status: 'confirmed' };
        }
        catch (error) {
            const type = getTwoFactorErrorType(error);
            if (type === 'CODE_INVALID')
                return { status: 'invalid', error };
            if (type === 'EMAIL_HASH_EXPIRED')
                return { status: 'expired', error };
            return { status: 'error', error };
        }
    };
    const resend = () => payload.forPasswordReset ?
        backend.privacy.requestPasswordRecovery() :
        backend.privacy.resendRecoveryEmail();
    const changeEmail = async() => {
        await backend.privacy.cancelRecoveryEmail();
        await options.navigation.sliceToEmail(options.tab);
        options.tab.close();
    };
    return { confirm, resend, changeEmail };
}
function nowInSeconds() {
    return Math.floor(Date.now() / 1000);
}
export function getForgotPasswordViewState(state, forEmail, now = nowInSeconds()) {
    const pendingResetDate = backend.model.auth.passwordDetails(state)?.pendingResetAt;
    if (pendingResetDate && pendingResetDate > now)
        return { mode: 'pending', pendingResetDate };
    if (pendingResetDate && pendingResetDate <= now)
        return { mode: 'ready', pendingResetDate };
    return { mode: forEmail ? 'trouble' : 'forgot' };
}
export function createForgotPasswordController(options) {
    const listeners = new Set();
    let state = options.state;
    let pending = false;
    let disposed = false;
    const now = options.now || nowInSeconds;
    const getState = () => getForgotPasswordViewState(state, options.forEmail, now());
    const notify = () => {
        if (disposed)
            return;
        const next = getState();
        listeners.forEach((listener) => listener(next));
    };
    const cancel = async() => {
        if (pending)
            return false;
        pending = true;
        try {
            await backend.privacy.declinePasswordReset();
            state = backend.model.auth.withPendingPasswordReset(state, undefined);
            notify();
            return true;
        }
        catch (_a) {
            options.onToast('Error.AnError');
            return false;
        }
        finally {
            pending = false;
        }
    };
    const reset = async() => {
        var _a, _b;
        if (pending)
            return false;
        const view = getState();
        if(backend.model.auth.hasRecovery(state) && !options.forEmail && view.mode !== 'ready') {
            pending = true;
            try {
                const result = await backend.privacy.requestPasswordRecovery();
                await options.navigation.openEmailConfirmation({
                    state,
                    email: backend.model.auth.sentCodeDetails(result)?.emailPattern,
                    length: 6,
                    forPasswordReset: true
                });
                return true;
            }
            catch (_c) {
                options.onToast('Error.AnError');
                return false;
            }
            finally {
                pending = false;
            }
        }
        if (!options.allowReset || !(await options.confirmReset()))
            return false;
        pending = true;
        try {
            const result = await backend.privacy.resetTwoFactorPassword();
            switch(backend.model.auth.resetPasswordResultKind(result)) {
                case ResetPasswordResultKind.FAILED_WAIT:
                    options.onToast('ResetPassword.Wait');
                    break;
                case ResetPasswordResultKind.REQUESTED_WAIT:
                    state = backend.model.auth.withPendingPasswordReset(state, backend.model.auth.resetPasswordDetails(result)?.untilDate);
                    notify();
                    if (options.forEmail)
                        await ((_b = (_a = options.navigation).sliceToPrivacy) === null || _b === void 0 ? void 0 : _b.call(_a, options.tab));
                    break;
                case ResetPasswordResultKind.OK:
                    options.onToast('ResetPassword.Success');
                    await options.navigation.sliceToSettings(options.tab);
                    options.tab.close();
                    break;
            }
            return true;
        }
        catch (_d) {
            options.onToast('Error.AnError');
            return false;
        }
        finally {
            pending = false;
        }
    };
    return {
        getState,
        subscribe(listener) {
            listeners.add(listener);
            listener(getState());
            return () => listeners.delete(listener);
        },
        cancel,
        reset,
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
