<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onMounted, ref } from 'vue';
import { canFocus } from '@helpers/dom/canFocus';
import { toastNew } from '@components/toast';
import { createI18nAdapter } from '@/vue/adapters';
import { createTwoFactorEmailController } from '@components/vueTabs/twoFactorAuthModel';
import TwoFactorIllustration from '@components/vueTabs/TwoFactorIllustration.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: true },
    navigation: { type: Object, required: true },
    confirmSkipEmail: { type: Function, required: false },
    onToast: { type: Function, required: false },
    staticVisuals: { type: Boolean, required: false }
});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const email = ref('');
const invalid = ref(false);
const submitting = ref(false);
const continueButton = ref();
const skipButton = ref();
const controller = createTwoFactorEmailController({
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
function setBusy(value) {
    submitting.value = value;
    if (continueButton.value)
        continueButton.value.disabled = value;
    if (skipButton.value)
        skipButton.value.disabled = value;
}
function defaultConfirmSkipEmail() {
    return __awaiter(this, void 0, void 0, function* () {
        const { default: confirmationPopup } = yield import('@components/confirmationPopup');
        try {
            yield confirmationPopup({
                titleLangKey: 'YourEmailSkipWarning',
                descriptionLangKey: 'YourEmailSkipWarningText',
                button: { langKey: 'YourEmailSkip', isDanger: true }
            });
            return true;
        }
        catch (_a) {
            return false;
        }
    });
}
function submit() {
    return __awaiter(this, void 0, void 0, function* () {
        invalid.value = false;
        const value = email.value.trim();
        setBusy(true);
        const result = yield controller.save(value);
        if (result.status === 'invalid')
            invalid.value = true;
        if (result.status === 'error')
            showToast('Error.AnError');
        setBusy(false);
    });
}
function skip() {
    return __awaiter(this, void 0, void 0, function* () {
        const confirmed = yield (props.confirmSkipEmail || defaultConfirmSkipEmail)();
        if (!confirmed)
            return;
        setBusy(true);
        const result = yield controller.skip();
        if (result.status === 'error')
            showToast('Error.AnError');
        setBusy(false);
    });
}
onMounted(() => {
    window.setTimeout(() => {
        var _a;
        if (canFocus((_a = props.payload.isFirst) !== null && _a !== void 0 ? _a : false)) {
            const input = props.tab.container.querySelector('[data-testid="two-factor-email-input"]');
            input === null || input === void 0 ? void 0 : input.focus();
        }
    }, 0);
});</script>

<template lang="pug">
TwoFactorSection(:tab="props.tab" variant="two-step-verification-email" caption="RecoveryEmail" test-id="two-factor-email")
  TwoFactorIllustration(kind="love-letter" :static-visuals="props.staticVisuals" test-id="two-factor-email-illustration")
  form(autocomplete="off" @submit.prevent="submit")
    .input-wrapper
      .input-field
        input.input-field-input(
          name="recovery-email"
          type="email"
          autocomplete="email"
          data-testid="two-factor-email-input"
          v-model="email"
          :class="{error: invalid}"
          @input="invalid = false"
        )
        .input-field-border
        label(for="recovery-email") {{ t('RecoveryEmail') }}
      .error-label(v-if="invalid" data-testid="two-factor-email-error") {{ t('EmailSetup.InvalidEmail') }}
      button.btn-primary.btn-color-primary.btn-large(ref="continueButton" type="submit" data-testid="two-factor-email-continue" :disabled="submitting") {{ t('Continue') }}
      button.btn-primary.btn-secondary.btn-primary-transparent.primary(ref="skipButton" type="button" data-testid="two-factor-email-skip" :disabled="submitting" @click="skip") {{ t('YourEmailSkip') }}
</template>
