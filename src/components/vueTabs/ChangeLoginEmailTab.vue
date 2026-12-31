<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import {createEmailSetupController, getEmailSetupError} from '@components/vueTabs/emailSetupModel';
import backend from '@backend';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  managers: {type: Object, required: true},
  navigation: {type: Object, required: true},
  staticVisuals: {type: Boolean, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const email = ref('');
const error = ref();
const loading = ref(false);
const input = ref();
const controller = createEmailSetupController(backend.account, {
  _: 'emailVerifyPurposeLoginChange'
});

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

async function submit() {
  if(loading.value) return;
  const value = email.value.trim();
  if(!value.includes('@')) {
    error.value = 'EmailSetup.InvalidEmail';
    await nextTick();
    input.value?.focus();
    return;
  }

  loading.value = true;
  error.value = undefined;
  try {
    const sentCode = await controller.send(value);
    props.navigation.openCode({
      controller,
      isInitialSetup: props.payload.isInitialSetup,
      sentCode
    });
  } catch(nextError) {
    error.value = getEmailSetupError(nextError);
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  props.tab.container.classList.add('change-login-email-container');
  i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
  window.requestAnimationFrame(() => input.value?.focus());
});
onBeforeUnmount(() => {
  props.tab.container.classList.remove('change-login-email-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
form.email-setup-page(data-testid="login-email-setup" :aria-busy="loading" @submit.prevent="submit")
  PasscodeLottie(v-if="!props.staticVisuals" name="Mailbox" :size="120")
  .email-setup-placeholder(v-else aria-hidden="true") 📬
  h2.email-setup-title {{ t(props.payload.isInitialSetup ? 'EmailSetup.Title' : 'EmailSetup.ChangeTitle') }}
  p.email-setup-subtitle {{ t(props.payload.isInitialSetup ? 'EmailSetup.Subtitle' : 'EmailSetup.ChangeSubtitle') }}
  .input-field.email-setup-input
    input.input-field-input(
      ref="input"
      v-model="email"
      name="login-email"
      type="email"
      autocomplete="email"
      data-testid="login-email-input"
      :disabled="loading"
      :class="{error: !!error}"
      @input="error = undefined"
    )
    .input-field-border
    label(for="login-email") {{ t('EmailSetup.InputCaption') }}
  .email-setup-footer
    .email-setup-error(v-if="error" role="alert" data-testid="login-email-error") {{ t(error) }}
    Button.email-setup-button(
      v-else
      type="submit"
      variant="primary"
      size="lg"
      full-width
      test-id="login-email-continue"
      :disabled="loading"
    ) {{ t('Continue') }}
</template>

<style lang="scss">
.change-login-email-container .sidebar-content {
  padding: var(--ds-space-4);
  background: var(--surface-color);
  height: auto;
}

.email-setup-page {
  min-height: min(var(--ds-size-420), calc(100dvh - var(--ds-size-80)));
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.email-setup-placeholder {
  font-size: var(--ds-text-5xl);
}

.email-setup-title {
  margin: var(--ds-space-5) 0 0;
  font-size: var(--ds-text-3xl);
  line-height: var(--ds-leading-none);
  font-weight: var(--ds-weight-semibold);
}

.email-setup-subtitle {
  margin: var(--ds-space-3) 0 0;
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-relaxed);
  text-align: center;
  text-wrap: balance;
}

.email-setup-input {
  margin-top: var(--ds-space-10);
  width: 100%;
  --height: var(--ds-space-12);
  --border-radius: var(--ds-radius-lg);
  --padding: var(--ds-space-3);
}

.email-setup-footer {
  margin: var(--ds-space-8) 0 auto;
  width: 100%;
  height: var(--ds-space-12);
}

.email-setup-button {
  border-radius: var(--ds-radius-xl);
  text-transform: uppercase;
}

.email-setup-error {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--danger-color);
  font-size: var(--ds-text-md);
  text-align: center;
}
</style>
