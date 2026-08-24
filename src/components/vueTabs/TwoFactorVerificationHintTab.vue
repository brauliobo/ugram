<script setup lang="ts">
import {onMounted, ref} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import {toastNew} from '@components/toast';
import {createI18nAdapter} from '@/vue/adapters';
import type {
  TwoFactorHintPayload,
  TwoFactorNavigation,
  TwoFactorTabBridge,
  TwoFactorToast,
  TwoFactorVisualOptions
} from '@components/vueTabs/twoFactorAuthModel';
import {validateTwoFactorHint} from '@components/vueTabs/twoFactorAuthModel';
import TwoFactorIllustration from '@components/vueTabs/TwoFactorIllustration.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';

const props = defineProps<{
  tab: TwoFactorTabBridge,
  payload: TwoFactorHintPayload,
  navigation: TwoFactorNavigation,
  onToast?: TwoFactorToast
} & TwoFactorVisualOptions>();

const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const hint = ref('');
const input = ref<HTMLInputElement>();

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function showToast(key: LangPackKey) {
  (props.onToast || ((nextKey) => toastNew({langPackKey: nextKey})))(key);
}

function openEmail(saveHint: boolean) {
  const nextHint = saveHint ? hint.value : undefined;
  if(!validateTwoFactorHint(nextHint || '', props.payload.newPassword || '')) {
    showToast('PasswordAsHintError');
    return;
  }

  void props.navigation.openEmail({
    state: props.payload.state,
    plainPassword: props.payload.plainPassword,
    newPassword: props.payload.newPassword,
    hint: nextHint,
    justSetPasssword: true
  });
}

onMounted(() => {
  window.setTimeout(() => input.value?.focus(), 0);
});
</script>

<template lang="pug">
TwoFactorSection(:tab="props.tab" variant="two-step-verification-hint" test-id="two-factor-hint")
  TwoFactorIllustration(kind="hint" :static-visuals="props.staticVisuals" test-id="two-factor-hint-illustration")
  form(autocomplete="off" @submit.prevent="openEmail(!!hint)")
    .input-wrapper
      .input-field
        input.input-field-input(
          ref="input"
          name="hint"
          type="text"
          autocomplete="off"
          data-testid="two-factor-hint-input"
          v-model="hint"
        )
        .input-field-border
        label(for="hint") {{ t('TwoStepAuth.SetupHintPlaceholder') }}
      button.btn-primary.btn-color-primary.btn-large(type="submit" data-testid="two-factor-hint-continue") {{ t('Continue') }}
      button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="two-factor-hint-skip" @click="openEmail(false)") {{ t('YourEmailSkip') }}
</template>
