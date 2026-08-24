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
import CodeInputFieldCompat from '@components/codeInputField';
import { wrapEmailPattern } from '@components/popups/emailSetup';
import I18n, { i18n } from '@lib/langPack';
import focusWhenConnected from '@helpers/dom/focusWhenConnected';
import lottieLoader from '@lib/lottie/lottieLoader';
import LottiePlayer from '@lib/lottie/lottiePlayer';
import mediaSizes from '@helpers/mediaSizes';
import replaceContent from '@helpers/dom/replaceContent';
import { createManagerAccess } from '@/vue/adapters/managers';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';
const props = defineProps({
    spec: { type: Object, required: true }
});
const emit = defineEmits(["navigate", "to-im"]);
const passwordManager = createManagerAccess().get('passwordManager');
const stickerMount = ref(null);
const codeMount = ref(null);
const subtitleMount = ref(null);
const errorText = ref('');
const submitting = ref(false);
const stickerSize = mediaSizes.isMobile ? 100 : 130;
let codeInputField;
let animation;
let cancelFocus;
let disposed = false;
function renderSubtitle() {
    if (!subtitleMount.value)
        return;
    replaceContent(subtitleMount.value, i18n('Login.ResetPassword.Subtitle', [
        wrapEmailPattern(props.spec.payload.email_pattern)
    ]));
}
function submitCode(code) {
    return __awaiter(this, void 0, void 0, function* () {
        if (disposed || submitting.value)
            return;
        submitting.value = true;
        codeInputField.disabled = true;
        try {
            yield passwordManager.confirmPasswordResetEmail(code);
            if (!disposed)
                emit('to-im');
        }
        catch (err) {
            if (disposed)
                return;
            codeInputField.error = true;
            codeInputField.value = '';
            errorText.value = err.type === 'CODE_INVALID' ?
                I18n.format('PHONE_CODE_INVALID', true) : I18n.format('Error.AnError', true);
        }
        finally {
            if (!disposed) {
                submitting.value = false;
                codeInputField.disabled = false;
            }
        }
    });
}
function clearError() {
    codeInputField.error = false;
    errorText.value = '';
}
onMounted(() => {
    var _a;
    renderSubtitle();
    codeInputField = new CodeInputFieldCompat({
        length: 6,
        onChange: clearError,
        onFill: submitCode
    });
    codeInputField.input.dataset.testid = 'auth-email-recover-code-input';
    (_a = codeMount.value) === null || _a === void 0 ? void 0 : _a.append(codeInputField.container);
    cancelFocus = focusWhenConnected(codeInputField.input, () => !disposed);
    if (stickerMount.value) {
        void lottieLoader.loadAnimationAsAsset({
            container: stickerMount.value,
            loop: false,
            autoplay: true,
            width: stickerSize,
            height: stickerSize
        }, 'Mailbox').then((loaded) => {
            if (disposed) {
                loaded.remove();
                return;
            }
            animation = loaded;
        }).catch((err) => {
            if (!disposed)
                console.warn('[Auth] recovery animation unavailable', err);
        });
    }
});
onUnmounted(() => {
    disposed = true;
    cancelFocus === null || cancelFocus === void 0 ? void 0 : cancelFocus();
    animation === null || animation === void 0 ? void 0 : animation.remove();
    codeInputField === null || codeInputField === void 0 ? void 0 : codeInputField.cleanup();
});</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageEmailRecover]" data-testid="auth-email-recover-card")
  div(:class="mediaStyles.container")
    div(:class="mediaStyles.sticker" :style="{'--sticker-size': stickerSize + 'px'}" ref="stickerMount")
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']") {{ i18n('Login.ResetPassword.Title') }}
    div(:class="[mediaStyles.subtitle, 'text-center']" ref="subtitleMount")
  div.input-wrapper
    div(ref="codeMount")
    div(:class="authStyles.errorLabel" data-testid="auth-email-recover-error") {{ errorText }}
    button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="auth-email-recover-cancel" :disabled="submitting" @click="emit('navigate', {name: 'password'})") {{ i18n('Login.ResetPassword.Cancel') }}
</template>
