var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { mountVue } from '@/vue';
import TwoFactorVerificationEmailConfirmationTab from '@components/vueTabs/TwoFactorVerificationEmailConfirmationTab.vue';
import TwoFactorVerificationEmailTab from '@components/vueTabs/TwoFactorVerificationEmailTab.vue';
import TwoFactorVerificationEnterPasswordTab from '@components/vueTabs/TwoFactorVerificationEnterPasswordTab.vue';
import TwoFactorVerificationHintTab from '@components/vueTabs/TwoFactorVerificationHintTab.vue';
import TwoFactorVerificationReEnterPasswordTab from '@components/vueTabs/TwoFactorVerificationReEnterPasswordTab.vue';
import TwoFactorVerificationSetTab from '@components/vueTabs/TwoFactorVerificationSetTab.vue';
import TwoFactorVerificationTab from '@components/vueTabs/TwoFactorVerificationTab.vue';
function host(className) {
    const element = document.createElement('div');
    element.className = className;
    document.body.append(element);
    return element;
}
function accountPassword(hasPassword, hasRecovery = false) {
    return {
        _: 'account.password',
        pFlags: { has_password: hasPassword, has_recovery: hasRecovery },
        hint: hasPassword ? 'A fake hint' : '',
        email_unconfirmed_pattern: undefined,
        pending_reset_date: undefined
    };
}
export function mountTwoFactorAuthE2E() {
    const hosts = [
        host('two-factor-main-e2e-host'),
        host('two-factor-main-enabled-e2e-host'),
        host('two-factor-enter-new-e2e-host'),
        host('two-factor-enter-current-e2e-host'),
        host('two-factor-re-enter-e2e-host'),
        host('two-factor-hint-e2e-host'),
        host('two-factor-email-e2e-host'),
        host('two-factor-confirmation-e2e-host'),
        host('two-factor-set-e2e-host')
    ];
    const mounts = [];
    const calls = [];
    const updates = [];
    const toasts = [];
    let closed = 0;
    const record = (name, payload) => calls.push({ name, payload });
    const makeTab = (container) => ({
        header: document.createElement('div'),
        container,
        close: () => {
            closed++;
            return true;
        },
        setConfirmationGuard: () => { }
    });
    const passwordManager = {
        getState: () => __awaiter(this, void 0, void 0, function* () { return accountPassword(true, true); }),
        updateSettings: (settings) => __awaiter(this, void 0, void 0, function* () {
            updates.push(settings);
            if (settings.email === 'pending@example.com') {
                throw { type: 'EMAIL_UNCONFIRMED_6' };
            }
            return true;
        }),
        check: () => __awaiter(this, void 0, void 0, function* () { return ({ _: 'auth.authorization' }); }),
        confirmPasswordEmail: () => __awaiter(this, void 0, void 0, function* () { return true; }),
        confirmPasswordResetEmail: () => __awaiter(this, void 0, void 0, function* () { return ({ _: 'auth.authorization' }); }),
        requestRecovery: () => __awaiter(this, void 0, void 0, function* () { return ({ email_pattern: 'r***@example.com' }); }),
        resendPasswordEmail: () => __awaiter(this, void 0, void 0, function* () { return true; }),
        cancelPasswordEmail: () => __awaiter(this, void 0, void 0, function* () { return true; }),
        resetPassword: () => __awaiter(this, void 0, void 0, function* () { return ({ _: 'account.resetPasswordOk' }); }),
        declinePasswordReset: () => __awaiter(this, void 0, void 0, function* () { return true; })
    };
    const managers = { passwordManager };
    const navigation = {
        openSet: (payload) => record('set', payload),
        openMain: (payload) => record('main', payload),
        openEnterPassword: (payload) => record('enter', payload),
        openReEnterPassword: (payload) => record('re-enter', payload),
        openHint: (payload) => record('hint', payload),
        openEmail: (payload) => record('email', payload),
        openEmailConfirmation: (payload) => record('confirmation', payload),
        removeFromHistory: (tab) => record('remove-history', tab),
        sliceToSettings: (tab) => record('settings', tab),
        sliceToPrivacy: (tab) => record('privacy', tab),
        sliceToEmail: (tab) => record('email-back', tab)
    };
    const state = {
        calls,
        updates,
        closed,
        toasts,
        destroy() {
            mounts.forEach((mount) => mount.unmount());
            hosts.forEach((element) => element.remove());
            delete window.__twoFactorAuthVueE2E;
        }
    };
    const mount = (component, index, props) => {
        mounts.push(mountVue({ component, target: hosts[index], props }));
    };
    mount(TwoFactorVerificationTab, 0, {
        tab: makeTab(hosts[0]),
        payload: { state: accountPassword(false) },
        managers,
        navigation,
        staticVisuals: true
    });
    mount(TwoFactorVerificationTab, 1, {
        tab: makeTab(hosts[1]),
        payload: { state: accountPassword(true, true), plainPassword: 'current-password' },
        managers,
        navigation,
        confirmDisable: () => __awaiter(this, void 0, void 0, function* () { return true; }),
        staticVisuals: true
    });
    mount(TwoFactorVerificationEnterPasswordTab, 2, {
        tab: makeTab(hosts[2]),
        payload: { state: accountPassword(false) },
        managers,
        navigation,
        staticVisuals: true
    });
    mount(TwoFactorVerificationEnterPasswordTab, 3, {
        tab: makeTab(hosts[3]),
        payload: { state: accountPassword(true, true), isFirst: true },
        managers,
        navigation,
        staticVisuals: true
    });
    mount(TwoFactorVerificationReEnterPasswordTab, 4, {
        tab: makeTab(hosts[4]),
        payload: { state: accountPassword(false), newPassword: 'new-password' },
        navigation,
        staticVisuals: true
    });
    mount(TwoFactorVerificationHintTab, 5, {
        tab: makeTab(hosts[5]),
        payload: { state: accountPassword(false), newPassword: 'new-password', plainPassword: 'current-password' },
        navigation,
        onToast: (key) => toasts.push(key),
        staticVisuals: true
    });
    mount(TwoFactorVerificationEmailTab, 6, {
        tab: makeTab(hosts[6]),
        payload: {
            state: accountPassword(false),
            newPassword: 'new-password',
            plainPassword: 'current-password',
            hint: 'hint',
            justSetPasssword: true,
            isFirst: true
        },
        managers,
        navigation,
        confirmSkipEmail: () => __awaiter(this, void 0, void 0, function* () { return true; }),
        onToast: (key) => toasts.push(key),
        staticVisuals: true
    });
    mount(TwoFactorVerificationEmailConfirmationTab, 7, {
        tab: makeTab(hosts[7]),
        payload: { state: accountPassword(false), email: 'person@example.com', length: 6, justSetPasssword: true },
        managers,
        navigation,
        onToast: (key) => toasts.push(key),
        staticVisuals: true
    });
    const setPayload = { messageFor: 'password' };
    mount(TwoFactorVerificationSetTab, 8, {
        tab: makeTab(hosts[8]),
        payload: setPayload,
        navigation,
        staticVisuals: true
    });
    Object.defineProperty(state, 'closed', {
        get: () => closed,
        enumerable: true
    });
    window.__twoFactorAuthVueE2E = state;
    return state;
}
