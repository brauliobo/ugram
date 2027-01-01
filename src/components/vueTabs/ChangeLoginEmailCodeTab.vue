<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import TwoFactorCodeInput from '@components/vueTabs/TwoFactorCodeInput.vue';
import {getEmailCodeError} from '@components/vueTabs/emailSetupModel';
import backend from '@backend';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  navigation: {type: Object, required: true},
  staticVisuals: {type: Boolean, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const code = ref('');
const error = ref();
const loading = ref(false);

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function focusInput() {
  void nextTick(() => {
    props.tab.container.querySelector('[data-testid="login-email-code"] input')?.focus();
  });
}

async function submit() {
  if(loading.value || code.value.length !== props.payload.sentCode.length) return;
  loading.value = true;
  error.value = undefined;
  try {
    await props.payload.controller.verify(code.value);
    props.navigation.finish(props.payload.isInitialSetup);
  } catch(nextError) {
    const nextErrorKey = getEmailCodeError(nextError);
    if(nextErrorKey === 'expired') {
      props.tab.close();
      return;
    }
    error.value = nextErrorKey;
    code.value = '';
    focusInput();
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  props.tab.container.classList.add('change-login-email-container');
  i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
  focusInput();
});
onBeforeUnmount(() => {
  props.tab.container.classList.remove('change-login-email-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
.email-setup-page(data-testid="login-email-code-step" :aria-busy="loading")
  PasscodeLottie(v-if="!props.staticVisuals" name="LoveLetter" :size="120")
  .email-setup-placeholder(v-else aria-hidden="true") 💌
  h2.email-setup-title {{ t('EmailSetup.CheckEmail') }}
  p.email-setup-subtitle {{ t('EmailSetup.CheckEmailSubtitle', [backend.model.auth.sentCodeDetails(props.payload.sentCode)?.emailPattern]) }}
  TwoFactorCodeInput(
    v-model="code"
    :length="props.payload.sentCode.length"
    :error="!!error"
    :disabled="loading"
    test-id="login-email-code"
    @update:model-value="error = undefined"
    @fill="submit"
  )
  .email-setup-footer
    .email-setup-error(v-if="error" role="alert" data-testid="login-email-code-error") {{ t(error) }}
    button.btn-primary.btn-color-primary.email-setup-button(v-else type="button" data-testid="login-email-verify" :disabled="loading || code.length !== props.payload.sentCode.length" @click="submit") {{ t('Continue') }}
</template>
