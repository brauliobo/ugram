<script setup lang="ts">
import {computed, ref} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import {createI18nAdapter} from '@/vue/adapters';
import type {
  TwoFactorMainPayload,
  TwoFactorManagers,
  TwoFactorNavigation,
  TwoFactorTabBridge,
  TwoFactorVisualOptions
} from '@components/vueTabs/twoFactorAuthModel';
import {toastNew} from '@components/toast';
import TwoFactorIllustration from '@components/vueTabs/TwoFactorIllustration.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';

const props = defineProps<{
  tab: TwoFactorTabBridge,
  payload: TwoFactorMainPayload,
  managers: TwoFactorManagers,
  navigation: TwoFactorNavigation,
  confirmDisable?: () => Promise<boolean>,
  onToast?: (key: LangPackKey) => void
} & TwoFactorVisualOptions>();

const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const hasPassword = computed(() => props.payload.state.pFlags.has_password);
const caption = computed<LangPackKey>(() => hasPassword.value ? 'TwoStepAuth.GenericHelp' : 'TwoStepAuth.SetPasswordHelp');

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

async function defaultConfirmDisable() {
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  try {
    await confirmationPopup({
      titleLangKey: 'TurnPasswordOffQuestionTitle',
      descriptionLangKey: 'TurnPasswordOffQuestion',
      button: {langKey: 'Disable', isDanger: true}
    });
    return true;
  } catch{
    return false;
  }
}

async function disablePassword() {
  const confirmed = await (props.confirmDisable || defaultConfirmDisable)();
  if(!confirmed) return;

  try {
    await props.managers.passwordManager.updateSettings({currentPassword: props.payload.plainPassword});
    await props.navigation.sliceToSettings(props.tab);
    props.tab.close();
  } catch{
    (props.onToast || ((key) => toastNew({langPackKey: key})))('Error.AnError');
  }
}

function openSetPassword() {
  void props.navigation.openEnterPassword({state: props.payload.state});
}

function openChangePassword() {
  void props.navigation.openEnterPassword({
    state: props.payload.state,
    plainPassword: props.payload.plainPassword
  });
}

function openEmail() {
  void props.navigation.openEmail({
    state: props.payload.state,
    hint: props.payload.state.hint,
    plainPassword: props.payload.plainPassword,
    newPassword: props.payload.plainPassword,
    isFirst: true
  });
}
</script>

<template lang="pug">
TwoFactorSection(:tab="props.tab" variant="two-step-verification-main" :caption="caption" test-id="two-factor-main")
  TwoFactorIllustration(kind="lock" :static-visuals="props.staticVisuals" test-id="two-factor-main-illustration")
  .input-wrapper(v-if="!hasPassword")
    button.btn-primary.btn-color-primary.btn-large(type="button" data-testid="two-factor-main-set" @click="openSetPassword") {{ t('TwoStepVerificationSetPassword') }}
  template(v-else)
    button.btn-primary.btn-transparent(type="button" data-testid="two-factor-main-change" @click="openChangePassword")
      span.button-icon.tgico.edit
      | {{ t('TwoStepAuth.ChangePassword') }}
    button.btn-primary.btn-transparent(type="button" data-testid="two-factor-main-disable" @click="disablePassword")
      span.button-icon.tgico.passwordoff
      | {{ t('TwoStepAuth.RemovePassword') }}
    button.btn-primary.btn-transparent(type="button" data-testid="two-factor-main-email" @click="openEmail")
      span.button-icon.tgico.email
      | {{ hasPassword && props.payload.state.pFlags.has_recovery ? t('TwoStepAuth.ChangeEmail') : t('TwoStepAuth.SetupEmail') }}
</template>
