<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onMounted, ref } from 'vue';
import { canFocus } from '@helpers/dom/canFocus';
import { toastNew } from '@components/toast';
import { createI18nAdapter } from '@/vue/adapters';
import { createTwoFactorEmailConfirmationController } from '@components/vueTabs/twoFactorAuthModel';
import TwoFactorCodeInput from '@components/vueTabs/TwoFactorCodeInput.vue';
import TwoFactorForgotPasswordLink from '@components/vueTabs/TwoFactorForgotPasswordLink.vue';
import TwoFactorIllustration from '@components/vueTabs/TwoFactorIllustration.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: true },
    navigation: { type: Object, required: true },
    onToast: { type: Function, required: false },
    staticVisuals: { type: Boolean, required: false }
});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const code = ref('');
const error = ref();
const submitting = ref(false);
const emailText = computed(() => props.payload.email);
const controller = createTwoFactorEmailConfirmationController({
    tab: props.tab,
    managers: props.managers,
    navigation: props.navigation,
    payload: props.payload
});
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function showToast(key) {
    (props.onToast || ((nextKey) => toastNew({ langPackKey: nextKey })))(key);
}
function confirm() {
    return __awaiter(this, void 0, void 0, function* () {
        if (submitting.value)
            return;
        submitting.value = true;
        error.value = undefined;
        const result = yield controller.confirm(code.value);
        switch (result.status) {
            case 'invalid-input':
            case 'invalid':
                error.value = 'TwoStepAuth.RecoveryCodeInvalid';
                code.value = '';
                break;
            case 'expired':
                error.value = 'TwoStepAuth.RecoveryCodeExpired';
                code.value = '';
                break;
            case 'error':
                showToast('Error.AnError');
                break;
        }
        submitting.value = false;
    });
}
function resend() {
    return __awaiter(this, void 0, void 0, function* () {
        if (submitting.value)
            return;
        submitting.value = true;
        try {
            yield controller.resend();
        }
        catch (_a) {
            showToast('Error.AnError');
        }
        finally {
            submitting.value = false;
        }
    });
}
function changeEmail() {
    return __awaiter(this, void 0, void 0, function* () {
        if (submitting.value)
            return;
        submitting.value = true;
        try {
            yield controller.changeEmail();
        }
        catch (_a) {
            showToast('Error.AnError');
            submitting.value = false;
        }
    });
}
onMounted(() => {
    window.setTimeout(() => {
        var _a, _b;
        if (canFocus((_a = props.payload.isFirst) !== null && _a !== void 0 ? _a : false)) {
            (_b = props.tab.container.querySelector('[data-testid="two-factor-email-code-input"]')) === null || _b === void 0 ? void 0 : _b.focus();
        }
    }, 0);
});</script>

<template lang="pug">
TwoFactorSection(
  :tab="props.tab"
  variant="two-step-verification-email-confirmation"
  caption="TwoStepAuth.ConfirmEmailCodeDesc"
  :caption-args="[emailText]"
  test-id="two-factor-email-confirmation"
)
  TwoFactorIllustration(kind="mailbox" :static-visuals="props.staticVisuals" test-id="two-factor-email-confirmation-illustration")
  .input-wrapper
    TwoFactorCodeInput(
      v-model="code"
      :length="props.payload.length"
      :error="!!error"
      :disabled="submitting"
      test-id="two-factor-email-code-input"
      @update:model-value="error = undefined"
      @fill="confirm"
    )
    .error-label(v-if="error" data-testid="two-factor-email-code-error") {{ t(error) }}
    button.btn-primary.btn-primary-transparent.primary(v-if="!props.payload.forPasswordReset" type="button" data-testid="two-factor-email-change" :disabled="submitting" @click="changeEmail") {{ t('TwoStepAuth.EmailCodeChangeEmail') }}
    button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="two-factor-email-resend" :disabled="submitting" @click="resend") {{ t('ResendCode') }}
    TwoFactorForgotPasswordLink(
      v-if="props.payload.forPasswordReset"
      :tab="props.tab"
      :state="props.payload.state"
      :managers="props.managers"
      :navigation="props.navigation"
      :for-email="true"
      :allow-reset="true"
    )
</template>
