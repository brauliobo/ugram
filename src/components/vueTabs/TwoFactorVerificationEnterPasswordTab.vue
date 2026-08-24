<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import type {AccountPassword} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import {canFocus} from '@helpers/dom/canFocus';
import {createI18nAdapter} from '@/vue/adapters';
import type {
  TwoFactorEnterPasswordPayload,
  TwoFactorManagers,
  TwoFactorNavigation,
  TwoFactorTabBridge,
  TwoFactorVisualOptions
} from '@components/vueTabs/twoFactorAuthModel';
import {
  createTwoFactorPasswordController,
  isTwoFactorPasswordNew,
  validateTwoFactorPassword
} from '@components/vueTabs/twoFactorAuthModel';
import TwoFactorForgotPasswordLink from '@components/vueTabs/TwoFactorForgotPasswordLink.vue';
import TwoFactorPasswordInput from '@components/vueTabs/TwoFactorPasswordInput.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';

const props = defineProps<{
  tab: TwoFactorTabBridge,
  payload: TwoFactorEnterPasswordPayload,
  managers: TwoFactorManagers,
  navigation: TwoFactorNavigation
} & TwoFactorVisualOptions>();

const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const state = ref<AccountPassword>(props.payload.state);
const password = ref('');
const error = ref<LangPackKey>();
const submitting = ref(false);
const input = ref<{focus: () => void, select: () => void}>();
const controller = createTwoFactorPasswordController({
  tab: props.tab,
  managers: props.managers,
  navigation: props.navigation
});
const isNew = isTwoFactorPasswordNew(props.payload.state, props.payload.plainPassword);
const label = computed<LangPackKey>(() => isNew ? 'PleaseEnterFirstPassword' : 'LoginPassword');
const labelText = computed(() => !isNew && state.value.hint ? state.value.hint : undefined);
let getStateInterval: number | undefined;

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function clearError() {
  error.value = undefined;
}

async function refreshState() {
  try {
    state.value = await props.managers.passwordManager.getState();
  } catch{
    // The current state remains authoritative until the manager can refresh it.
  }
}

async function submit() {
  if(submitting.value) return;
  clearError();
  if(!validateTwoFactorPassword(password.value)) {
    error.value = 'PleaseEnterFirstPassword';
    return;
  }

  submitting.value = true;
  try {
    if(isNew) {
      controller.openNewPassword(password.value, props.payload);
      return;
    }

    const result = await controller.checkCurrentPassword(password.value, state.value);
    if(result.status === 'rejected') {
      error.value = 'PASSWORD_HASH_INVALID';
      input.value?.select();
    }
  } catch{
    error.value = 'PASSWORD_HASH_INVALID';
    input.value?.select();
    void refreshState();
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  if(!isNew) {
    void refreshState();
    getStateInterval = window.setInterval((): void => {
      void refreshState();
    }, 10e3);
  }
  window.setTimeout(() => {
    if(canFocus(props.payload.isFirst ?? true)) input.value?.focus();
  }, 0);
});

onBeforeUnmount(() => {
  if(getStateInterval) window.clearInterval(getStateInterval);
});
</script>

<template lang="pug">
TwoFactorSection(:tab="props.tab" variant="two-step-verification-enter-password" test-id="two-factor-enter-password")
  form(autocomplete="off" @submit.prevent="submit")
    TwoFactorPasswordInput(
      ref="input"
      v-model="password"
      name="enter-password"
      :label="label"
      :label-text="labelText"
      :error="!!error"
      test-id="two-factor-enter-password-input"
    )
    TwoFactorForgotPasswordLink(
      v-if="!isNew"
      :tab="props.tab"
      :state="state"
      :managers="props.managers"
      :navigation="props.navigation"
      :for-email="false"
      :allow-reset="true"
    )
    .input-wrapper
      .error-label(v-if="error" data-testid="two-factor-enter-password-error") {{ t(error) }}
      button.btn-primary.btn-color-primary.btn-large(type="submit" data-testid="two-factor-enter-password-continue" :disabled="submitting") {{ t(submitting ? 'PleaseWait' : 'Continue') }}
</template>
