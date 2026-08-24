<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import type {AccountPassword} from '@layer';
import type {FormatterArguments, LangPackKey} from '@lib/langPack';
import {toastNew} from '@components/toast';
import {createI18nAdapter} from '@/vue/adapters';
import type {
  ForgotPasswordViewState,
  TwoFactorManagers,
  TwoFactorNavigation,
  TwoFactorTabBridge,
  TwoFactorToast
} from '@components/vueTabs/twoFactorAuthModel';
import {createForgotPasswordController} from '@components/vueTabs/twoFactorAuthModel';

const props = defineProps<{
  tab: TwoFactorTabBridge,
  state: AccountPassword,
  managers: TwoFactorManagers,
  navigation: TwoFactorNavigation,
  forEmail: boolean,
  allowReset: boolean,
  confirmReset?: () => Promise<boolean>,
  onToast?: TwoFactorToast
}>();

const view = ref<ForgotPasswordViewState>({
  mode: 'forgot'
});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
let unsubscribe: (() => void) | undefined;
let controller: ReturnType<typeof createForgotPasswordController>;

const labelKey = computed<LangPackKey>(() => {
  if(view.value.mode === 'pending') return 'ResetPassword.RequestPending';
  if(view.value.mode === 'ready') return 'ResetPassword.Action';
  return view.value.mode === 'trouble' ? 'TroubleEmail' : 'ForgotPassword';
});

function t(key: LangPackKey, args?: FormatterArguments) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function defaultToast(key: LangPackKey, args?: Parameters<TwoFactorToast>[1]) {
  toastNew({langPackKey: key, langPackArguments: args});
}

async function defaultConfirmReset() {
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  try {
    await confirmationPopup({
      titleLangKey: 'ResetPassword.Title',
      descriptionLangKey: view.value.mode === 'ready' ? 'ResetPassword.Confirm' :
        props.forEmail ? 'ResetPassword.TroubleText' : 'ResetPassword.NoRecovery',
      button: {langKey: 'Reset'}
    });
    return true;
  } catch{
    return false;
  }
}

function resetText() {
  if(view.value.mode !== 'pending') return '';
  const seconds = Math.max(0, (view.value.pendingResetDate || 0) - Math.floor(Date.now() / 1000));
  return `${seconds}s`;
}

function pendingText() {
  return t('ResetPassword.RequestPending', [resetText()]);
}

async function handleClick() {
  await controller.reset();
}

async function handleCancel() {
  await controller.cancel();
}

onMounted(() => {
  controller = createForgotPasswordController({
    tab: props.tab,
    state: props.state,
    managers: props.managers,
    navigation: props.navigation,
    forEmail: props.forEmail,
    allowReset: props.allowReset,
    confirmReset: props.confirmReset || defaultConfirmReset,
    onToast: props.onToast || defaultToast
  });
  unsubscribe = controller.subscribe((nextState) => view.value = nextState);
});

onBeforeUnmount(() => {
  unsubscribe?.();
  controller?.dispose();
});
</script>

<template lang="pug">
div.two-factor-forgot(data-testid="two-factor-forgot")
  template(v-if="view.mode === 'pending'")
    span {{ pendingText() }}
    button.two-factor-link(type="button" data-testid="two-factor-forgot-cancel" @click="handleCancel") {{ t('Cancel') }}
  button.two-factor-link(v-else type="button" data-testid="two-factor-forgot-reset" @click="handleClick") {{ t(labelKey) }}
</template>
