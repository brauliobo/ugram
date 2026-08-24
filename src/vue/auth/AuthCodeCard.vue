<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onMounted, onUnmounted, ref, shallowRef, toRaw, watch } from 'vue';
import { i18n } from '@lib/langPack';
import { getIconContent } from '@components/icon';
import CodeInputFieldCompat from '@components/codeInputField';
import { wrapEmailPattern } from '@components/popups/emailSetup';
import { SimpleConfirmationPopup } from '@components/popups/simpleConfirmation';
import { toastNew } from '@components/toast';
import { wrapFormattedDuration } from '@components/wrappers/wrapDuration';
import anchorCallback from '@helpers/dom/anchorCallback';
import focusWhenConnected from '@helpers/dom/focusWhenConnected';
import formatDuration from '@helpers/formatDuration';
import mediaSizes from '@helpers/mediaSizes';
import replaceContent from '@helpers/dom/replaceContent';
import { fastRaf } from '@helpers/schedulers';
import tsNow from '@helpers/tsNow';
import setBlankToAnchor from '@lib/richTextProcessor/setBlankToAnchor';
import ctx from '@environment/ctx';
import lottieLoader from '@lib/lottie/lottieLoader';
import TrackingMonkey from '@components/monkeys/tracking';
import { createI18nAdapter } from '@/vue/adapters/i18n';
import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { createManagerAccess } from '@/vue/adapters/managers';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';
const props = defineProps({
    spec: { type: Object, required: true }
});
const emit = defineEmits(["navigate", "to-im"]);
const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const appStateManager = managerAccess.get('appStateManager');
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
i18nAdapter.subscribe(() => {
    ++languageVersion.value;
}, i18nLifecycle);
const sentCode = shallowRef(toRaw(props.spec.payload));
const codeInputHost = ref(null);
const stickerHost = ref(null);
const sentTypeHost = ref(null);
const resetEmailHost = ref(null);
const errorHost = ref(null);
const hasResetEmailContent = ref(false);
const disposed = ref(false);
const editIcon = getIconContent('edit');
const stickerSize = mediaSizes.isMobile ? 100 : 130;
let codeInputField;
let monkey;
let player;
let resetEmailTimer;
let cancelFocus;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function getCodeLength(type) {
    return 'length' in type ? type.length : 6;
}
function setError(value) {
    if (errorHost.value) {
        replaceContent(errorHost.value, value);
    }
}
function clearError() {
    setError('');
}
function setResetEmailContent(node) {
    hasResetEmailContent.value = !!node;
    if (resetEmailHost.value) {
        resetEmailHost.value.replaceChildren();
        if (node)
            resetEmailHost.value.append(node);
    }
}
function clearResetEmailTimer() {
    if (resetEmailTimer !== undefined) {
        ctx.clearTimeout(resetEmailTimer);
        resetEmailTimer = undefined;
    }
}
function handleResetEmail() {
    const current = sentCode.value;
    void accountManager.resetLoginEmail(current.phone_number, current.phone_code_hash).then((code) => {
        if (disposed.value)
            return;
        if (code._ === 'auth.sentCode') {
            sentCode.value = Object.assign(code, { phone_number: current.phone_number });
            if (sentCode.value.type._ === 'auth.sentCodeTypeEmailCode') {
                updatePendingEmail(sentCode.value.type);
            }
            else {
                applySentCode();
            }
        }
        else {
            console.error(code);
            toastNew({ langPackKey: 'Error.AnError' });
        }
    }).catch((err) => {
        if (disposed.value)
            return;
        if (err.type.includes('TASK_ALREADY_EXISTS')) {
            void SimpleConfirmationPopup.show({
                titleLangKey: 'Login.ResetEmail.NeedPremium',
                descriptionLangKey: 'Login.ResetEmail.NeedPremiumText',
                button: { langKey: 'OK' }
            });
        }
        else {
            console.error(err);
            toastNew({ langPackKey: 'Error.AnError' });
        }
    });
}
function updatePendingEmail(type) {
    clearResetEmailTimer();
    if (type.reset_pending_date != null) {
        const diff = type.reset_pending_date - tsNow(true);
        if (diff <= 0 || type.reset_pending_date <= 0) {
            setResetEmailContent(i18n('Login.ResetEmail.PleaseWait'));
            handleResetEmail();
            return;
        }
        setResetEmailContent(i18n('Login.ResetEmail.Pending', [
            wrapFormattedDuration(formatDuration(diff, 2)),
            anchorCallback(handleResetEmail)
        ]));
        resetEmailTimer = ctx.setTimeout(() => updatePendingEmail(type), 30000);
        return;
    }
    if (type.reset_available_period != null) {
        setResetEmailContent(i18n('TroubleEmail', [
            anchorCallback(() => {
                void SimpleConfirmationPopup.show({
                    titleLangKey: 'Login.ResetEmail.Title',
                    descriptionLangKey: 'Login.ResetEmail.Text',
                    descriptionArgs: [wrapFormattedDuration(formatDuration(type.reset_available_period, 2))],
                    button: { langKey: 'Login.ResetEmail.Title' }
                }).then(handleResetEmail);
            })
        ]));
    }
}
function setSentTypeContent(type) {
    let key;
    let args;
    switch (type._) {
        case 'auth.sentCodeTypeSms':
            key = 'Login.Code.SentSms';
            break;
        case 'auth.sentCodeTypeApp':
            key = 'Login.Code.SentInApp';
            break;
        case 'auth.sentCodeTypeCall':
            key = 'Login.Code.SentCall';
            break;
        case 'auth.sentCodeTypeFragmentSms': {
            key = 'PhoneNumber.Code.Fragment.Info';
            const anchor = document.createElement('a');
            setBlankToAnchor(anchor);
            anchor.href = type.url;
            args = [anchor];
            break;
        }
        case 'auth.sentCodeTypeEmailCode':
            key = 'Login.Code.SentEmail';
            args = [wrapEmailPattern(type.email_pattern)];
            updatePendingEmail(type);
            break;
        default:
            key = 'Login.Code.SentUnknown';
            args = [type._];
            break;
    }
    if (sentTypeHost.value) {
        replaceContent(sentTypeHost.value, i18n(key, args));
    }
}
function rebuildAnimation() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        monkey === null || monkey === void 0 ? void 0 : monkey.remove();
        monkey = undefined;
        player === null || player === void 0 ? void 0 : player.remove();
        player = undefined;
        (_a = stickerHost.value) === null || _a === void 0 ? void 0 : _a.replaceChildren();
        if (!stickerHost.value)
            return;
        const type = sentCode.value.type;
        if (type._ === 'auth.sentCodeTypeFragmentSms') {
            const container = document.createElement('div');
            container.classList.add('media-sticker-wrapper');
            stickerHost.value.append(container);
            const animation = yield lottieLoader.loadAnimationAsAsset({
                container,
                loop: true,
                autoplay: true,
                width: stickerSize,
                height: stickerSize
            }, 'jolly_roger');
            if (disposed.value) {
                animation.remove();
                return;
            }
            player = animation;
            yield lottieLoader.waitForFirstFrame(animation);
            return;
        }
        monkey = new TrackingMonkey(codeInputField, stickerSize);
        stickerHost.value.append(monkey.container);
        yield monkey.load();
    });
}
function applySentCode() {
    const current = sentCode.value;
    codeInputField.options.length = getCodeLength(current.type);
    codeInputField.value = '';
    clearError();
    clearResetEmailTimer();
    setResetEmailContent();
    setSentTypeContent(current.type);
    void appStateManager.pushToState('authState', { _: 'authStateAuthCode', sentCode: current });
    void rebuildAnimation().catch((err) => {
        if (!disposed.value)
            console.warn('[Auth] code animation unavailable', err);
    });
}
function submitCode(code) {
    return __awaiter(this, void 0, void 0, function* () {
        if (disposed.value)
            return;
        codeInputField.disabled = true;
        const current = sentCode.value;
        const params = {
            phone_number: current.phone_number,
            phone_code_hash: current.phone_code_hash,
            phone_code: code
        };
        try {
            const response = yield accountManager.signIn(params);
            if (disposed.value)
                return;
            switch (response._) {
                case 'auth.authorization':
                    emit('to-im');
                    return;
                case 'auth.authorizationSignUpRequired':
                    emit('navigate', {
                        name: 'signUp',
                        payload: {
                            phone_number: current.phone_number,
                            phone_code_hash: current.phone_code_hash
                        }
                    });
                    return;
            }
        }
        catch (err) {
            if (disposed.value)
                return;
            const type = String(err.type);
            switch (type) {
                case 'SESSION_PASSWORD_NEEDED':
                    emit('navigate', { name: 'password' });
                    setTimeout(() => {
                        if (!disposed.value)
                            codeInputField.value = '';
                    }, 300);
                    return;
                case 'PHONE_CODE_EXPIRED':
                    codeInputField.error = true;
                    setError(t('PHONE_CODE_EXPIRED'));
                    break;
                case 'PHONE_CODE_EMPTY':
                case 'PHONE_CODE_INVALID':
                    codeInputField.error = true;
                    setError(t('PHONE_CODE_INVALID'));
                    break;
                default:
                    codeInputField.error = true;
                    setError(type);
                    break;
            }
            codeInputField.value = '';
            fastRaf(() => {
                if (!disposed.value)
                    codeInputField.input.focus();
            });
        }
        codeInputField.disabled = false;
    });
}
function goBackToPhone() {
    emit('navigate', { name: 'signIn' });
}
watch(() => props.spec.payload, (payload) => {
    if (disposed.value || payload === sentCode.value)
        return;
    sentCode.value = toRaw(payload);
    if (codeInputField)
        applySentCode();
});
onMounted(() => {
    var _a;
    codeInputField = new CodeInputFieldCompat({
        length: getCodeLength(sentCode.value.type),
        onChange: clearError,
        onFill: submitCode,
        class: authStyles.codeInputField
    });
    codeInputField.input.dataset.testid = 'auth-code-input';
    (_a = codeInputHost.value) === null || _a === void 0 ? void 0 : _a.append(codeInputField.container);
    applySentCode();
    cancelFocus = focusWhenConnected(codeInputField.input, () => !disposed.value);
});
onUnmounted(() => {
    disposed.value = true;
    i18nLifecycle.dispose();
    cancelFocus === null || cancelFocus === void 0 ? void 0 : cancelFocus();
    clearResetEmailTimer();
    monkey === null || monkey === void 0 ? void 0 : monkey.remove();
    player === null || player === void 0 ? void 0 : player.remove();
    codeInputField === null || codeInputField === void 0 ? void 0 : codeInputField.cleanup();
});</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageAuthCode]" data-testid="auth-code-card")
  div(:class="mediaStyles.container")
    div(:class="mediaStyles.sticker" :style="{'--sticker-size': stickerSize + 'px'}" ref="stickerHost")
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']")
      div(:class="authStyles.phoneWrapper")
        h4(:class="authStyles.phone") {{ sentCode.phone_number }}
        button.btn-icon(type="button" :class="authStyles.phoneEdit" data-testid="auth-edit-phone" @click="goBackToPhone")
          span.tgico {{ editIcon }}
    div(:class="[mediaStyles.subtitle, mediaStyles.secondary, 'text-center']" ref="sentTypeHost")
  div.input-wrapper
    div(ref="codeInputHost")
    div(:class="authStyles.errorLabel" data-testid="auth-code-error" aria-live="polite" ref="errorHost")
    div(v-show="hasResetEmailContent" :class="authStyles.forgotLink" data-testid="auth-reset-email" ref="resetEmailHost")
</template>
