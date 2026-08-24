<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onMounted, onUnmounted, ref } from 'vue';
import { i18n } from '@lib/langPack';
import PasswordInputField from '@components/passwordInputField';
import PasswordMonkey from '@components/monkeys/password';
import { SimpleConfirmationPopup } from '@components/popups/simpleConfirmation';
import { toastNew } from '@components/toast';
import { wrapFormattedDuration } from '@components/wrappers/wrapDuration';
import anchorCallback from '@helpers/dom/anchorCallback';
import focusWhenConnected from '@helpers/dom/focusWhenConnected';
import formatDuration from '@helpers/formatDuration';
import htmlToSpan from '@helpers/dom/htmlToSpan';
import mediaSizes from '@helpers/mediaSizes';
import replaceContent from '@helpers/dom/replaceContent';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import { createI18nAdapter } from '@/vue/adapters/i18n';
import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { createManagerAccess } from '@/vue/adapters/managers';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';
defineProps({
    spec: { type: Object, required: true }
});
const emit = defineEmits(["navigate", "to-im"]);
const managerAccess = createManagerAccess();
const passwordManager = managerAccess.get('passwordManager');
const accountManager = managerAccess.get('appAccountManager');
const appStateManager = managerAccess.get('appStateManager');
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
i18nAdapter.subscribe(() => {
    ++languageVersion.value;
}, i18nLifecycle);
const passwordMount = ref(null);
const monkeyMount = ref(null);
const resetLinkMount = ref(null);
const submitting = ref(false);
const resetLoading = ref(false);
const stateLoading = ref(false);
const nextKey = ref('Login.Next');
const stickerSize = mediaSizes.isMobile ? 100 : 130;
let passwordInputField;
let passwordInput;
let monkey;
let state;
let getStateInterval;
let cancelFocus;
let disposed = false;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function clearStateInterval() {
    if (getStateInterval !== undefined) {
        clearInterval(getStateInterval);
        getStateInterval = undefined;
    }
}
function deleteForgottenAccount() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            yield SimpleConfirmationPopup.show({
                titleLangKey: 'Login.ResetPassword.Title',
                descriptionLangKey: 'Login.ResetPassword.NoEmailText',
                button: {
                    langKey: 'Login.ResetPassword.ResetAccount',
                    isDanger: true
                }
            });
            yield SimpleConfirmationPopup.show({
                titleLangKey: 'Login.ResetAccount.Title',
                descriptionLangKey: 'Login.ResetAccount.Text',
                button: {
                    langKey: 'Login.ResetPassword.ResetAccount',
                    isDanger: true
                }
            });
        }
        catch (_a) {
            return;
        }
        try {
            yield accountManager.deleteAccount('Forgot password');
            emit('navigate', { name: 'signIn' });
        }
        catch (err) {
            const type = err.type;
            if (type === '2FA_RECENT_CONFIRM') {
                void SimpleConfirmationPopup.show({
                    titleLangKey: 'Login.ResetAccountFail.Title',
                    descriptionLangKey: 'Login.ResetAccountFail.TextCancelled',
                    button: { langKey: 'OK' }
                });
            }
            else if (type.startsWith('2FA_CONFIRM_WAIT_')) {
                const waitTime = +type.replace('2FA_CONFIRM_WAIT_', '');
                void SimpleConfirmationPopup.show({
                    titleLangKey: 'Login.ResetAccountFail.Title',
                    descriptionLangKey: 'Login.ResetAccountFail.TextWait',
                    descriptionArgs: [wrapFormattedDuration(formatDuration(waitTime))],
                    button: { langKey: 'OK' }
                });
            }
            else {
                console.error(err);
                toastNew({ langPackKey: 'Error.AnError' });
            }
        }
    });
}
function requestRecovery() {
    return __awaiter(this, void 0, void 0, function* () {
        if (resetLoading.value || disposed)
            return;
        resetLoading.value = true;
        try {
            const response = yield passwordManager.requestRecovery();
            if (disposed)
                return;
            emit('navigate', { name: 'emailRecover', payload: { email_pattern: response.email_pattern } });
        }
        catch (err) {
            if (disposed)
                return;
            if (err.type === 'PASSWORD_RECOVERY_NA') {
                yield deleteForgottenAccount();
            }
            else {
                toastNew({ langPackKey: 'Error.AnError' });
            }
        }
        finally {
            if (!disposed)
                resetLoading.value = false;
        }
    });
}
function renderResetLink() {
    if (!resetLinkMount.value)
        return;
    replaceContent(resetLinkMount.value, i18n('ForgotPassword', [anchorCallback(() => {
            void requestRecovery();
        })]));
}
function getState() {
    return __awaiter(this, void 0, void 0, function* () {
        if (disposed || stateLoading.value)
            return;
        stateLoading.value = true;
        try {
            const nextState = yield passwordManager.getState();
            if (disposed)
                return;
            state = nextState;
            if (state.hint) {
                replaceContent(passwordInputField.label, htmlToSpan(wrapEmojiText(state.hint)));
            }
            else {
                passwordInputField.setLabel();
            }
        }
        catch (err) {
            if (!disposed)
                console.warn('[Auth] password state unavailable', err);
        }
        finally {
            stateLoading.value = false;
        }
    });
}
function submit() {
    return __awaiter(this, void 0, void 0, function* () {
        if (disposed || submitting.value || !passwordInput)
            return;
        if (!passwordInput.value.length) {
            passwordInput.classList.add('error');
            return;
        }
        if (!state) {
            void getState();
            return;
        }
        submitting.value = true;
        passwordInput.disabled = true;
        nextKey.value = 'PleaseWait';
        const value = passwordInput.value;
        passwordInputField.setValueSilently('' + Math.random());
        passwordInputField.setValueSilently(value);
        let authorizationSucceeded = false;
        try {
            const response = yield passwordManager.check(value, state);
            if (disposed)
                return;
            if (response._ === 'auth.authorization') {
                authorizationSucceeded = true;
                clearStateInterval();
                monkey === null || monkey === void 0 ? void 0 : monkey.remove();
                emit('to-im');
                return;
            }
            nextKey.value = response._;
        }
        catch (_a) {
            if (disposed)
                return;
            passwordInput.classList.add('error');
            nextKey.value = 'PASSWORD_HASH_INVALID';
            passwordInput.select();
            void getState();
        }
        finally {
            if (!disposed && !authorizationSucceeded) {
                submitting.value = false;
                passwordInput.disabled = false;
            }
        }
    });
}
function onKeypress(event) {
    passwordInput.classList.remove('error');
    nextKey.value = 'Login.Next';
    if (event.key === 'Enter') {
        void submit();
    }
}
onMounted(() => {
    var _a, _b;
    void appStateManager.pushToState('authState', { _: 'authStatePassword' });
    passwordInputField = new PasswordInputField({
        label: 'LoginPassword',
        name: 'password'
    });
    passwordInput = passwordInputField.input;
    passwordInput.dataset.testid = 'auth-password-input';
    passwordInput.addEventListener('keypress', onKeypress);
    (_a = passwordMount.value) === null || _a === void 0 ? void 0 : _a.append(passwordInputField.container);
    monkey = new PasswordMonkey(passwordInputField, stickerSize);
    (_b = monkeyMount.value) === null || _b === void 0 ? void 0 : _b.append(monkey.container);
    void monkey.load().catch((err) => {
        if (!disposed)
            console.warn('[Auth] password animation unavailable', err);
    });
    renderResetLink();
    getStateInterval = window.setInterval(() => {
        void getState();
    }, 10e3);
    void getState();
    cancelFocus = focusWhenConnected(passwordInput, () => !disposed);
});
onUnmounted(() => {
    disposed = true;
    i18nLifecycle.dispose();
    cancelFocus === null || cancelFocus === void 0 ? void 0 : cancelFocus();
    clearStateInterval();
    passwordInput === null || passwordInput === void 0 ? void 0 : passwordInput.removeEventListener('keypress', onKeypress);
    monkey === null || monkey === void 0 ? void 0 : monkey.remove();
    passwordInputField === null || passwordInputField === void 0 ? void 0 : passwordInputField.container.remove();
});</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pagePassword]" data-testid="auth-password-card")
  div(:class="mediaStyles.container")
    div(:class="mediaStyles.sticker" :style="{'--sticker-size': stickerSize + 'px'}" ref="monkeyMount")
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']") {{ t('Login.Password.Title') }}
    div(:class="[mediaStyles.subtitle, 'text-center']") {{ t('Login.Password.Subtitle') }}
  div.input-wrapper
    div(ref="passwordMount")
    div(:class="authStyles.forgotLink" data-testid="auth-forgot-password" ref="resetLinkMount")
    button.btn-primary.btn-color-primary(type="button" data-testid="auth-password-submit" :disabled="submitting" @click="submit")
      span {{ t(nextKey) }}
      svg.preloader-circular(v-if="submitting" xmlns="http://www.w3.org/2000/svg" viewBox="25 25 50 50")
        circle.preloader-path(cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10")
</template>
