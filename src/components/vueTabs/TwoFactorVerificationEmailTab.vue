<script setup lang="ts">
import {onMounted, ref} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import {canFocus} from '@helpers/dom/canFocus';
import {toastNew} from '@components/toast';
import {createI18nAdapter} from '@/vue/adapters';
import type {
  TwoFactorEmailPayload,
  TwoFactorManagers,
  TwoFactorNavigation,
  TwoFactorTabBridge,
  TwoFactorToast,
  TwoFactorVisualOptions
} from '@components/vueTabs/twoFactorAuthModel';
import {createTwoFactorEmailController} from '@components/vueTabs/twoFactorAuthModel';
import TwoFactorIllustration from '@components/vueTabs/TwoFactorIllustration.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';

const props = defineProps<{
  tab: TwoFactorTabBridge,
  payload: TwoFactorEmailPayload,
  managers: TwoFactorManagers,
  navigation: TwoFactorNavigation,
  confirmSkipEmail?: () => Promise<boolean>,
  onToast?: TwoFactorToast
} & TwoFactorVisualOptions>();

const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const email = ref('');
const invalid = ref(false);
const submitting = ref(false);
const continueButton = ref<HTMLButtonElement>();
const skipButton = ref<HTMLButtonElement>();

const controller = createTwoFactorEmailController({
  tab: props.tab,
  managers: props.managers,
  navigation: props.navigation,
  payload: props.payload
});

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function showToast(key: LangPackKey) {
  (props.onToast || ((nextKey) => toastNew({langPackKey: nextKey})))(key);
}

function setBusy(value: boolean) {
  submitting.value = value;
  if(continueButton.value) continueButton.value.disabled = value;
  if(skipButton.value) skipButton.value.disabled = value;
}

async function defaultConfirmSkipEmail() {
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  try {
    await confirmationPopup({
      titleLangKey: 'YourEmailSkipWarning',
      descriptionLangKey: 'YourEmailSkipWarningText',
      button: {langKey: 'YourEmailSkip', isDanger: true}
    });
    return true;
  } catch{
    return false;
  }
}

async function submit() {
  invalid.value = false;
  const value = email.value.trim();
  setBusy(true);
  const result = await controller.save(value);
  if(result.status === 'invalid') invalid.value = true;
  if(result.status === 'error') showToast('Error.AnError');
  setBusy(false);
}

async function skip() {
  const confirmed = await (props.confirmSkipEmail || defaultConfirmSkipEmail)();
  if(!confirmed) return;
  setBusy(true);
  const result = await controller.skip();
  if(result.status === 'error') showToast('Error.AnError');
  setBusy(false);
}

onMounted(() => {
  window.setTimeout(() => {
    if(canFocus(props.payload.isFirst ?? false)) {
      const input = props.tab.container.querySelector<HTMLInputElement>('[data-testid="two-factor-email-input"]');
      input?.focus();
    }
  }, 0);
});
</script>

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
