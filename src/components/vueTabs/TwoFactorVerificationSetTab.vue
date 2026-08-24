<script setup lang="ts">
import {onMounted, ref} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import {createI18nAdapter} from '@/vue/adapters';
import type {
  TwoFactorNavigation,
  TwoFactorSetPayload,
  TwoFactorTabBridge,
  TwoFactorVisualOptions
} from '@components/vueTabs/twoFactorAuthModel';
import TwoFactorIllustration from '@components/vueTabs/TwoFactorIllustration.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';

const props = defineProps<{
  tab: TwoFactorTabBridge,
  payload: TwoFactorSetPayload,
  navigation: TwoFactorNavigation
} & TwoFactorVisualOptions>();

const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const caption = (): LangPackKey => props.payload.messageFor === 'password' ?
  'TwoStepVerificationPasswordSetInfo' : 'TwoStepVerificationEmailSetInfo';

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

onMounted(() => {
  void props.navigation.sliceToSettings(props.tab);
});
</script>

<template lang="pug">
TwoFactorSection(:tab="props.tab" variant="two-step-verification-set" :caption="caption()" test-id="two-factor-set")
  TwoFactorIllustration(kind="party" :static-visuals="props.staticVisuals" test-id="two-factor-set-illustration")
  .input-wrapper
    button.btn-primary.btn-color-primary.btn-large(type="button" data-testid="two-factor-set-return" @click="props.tab.close()") {{ t('TwoStepVerificationPasswordReturnSettings') }}
</template>
