<script setup>
import {computed, onBeforeUnmount, onMounted, ref, toRaw} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsStack from '@/vue/common/DsStack.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const page = ref(0);
const email = ref('');
const code = ref('');
const sentCode = ref();
const error = ref();
const loading = ref(false);
const emailInput = ref();
const codeInput = ref();
const title = computed(() => page.value ? 'EmailSetup.CheckEmail' : props.popupProps.isInitialSetup ? 'EmailSetup.Title' : 'EmailSetup.ChangeTitle');
const subtitle = computed(() => page.value ? 'EmailSetup.CheckEmailSubtitle' : props.popupProps.isInitialSetup ? 'EmailSetup.Subtitle' : 'EmailSetup.ChangeSubtitle');
const canSubmit = computed(() => page.value ? code.value.length === (sentCode.value?.length || 6) : email.value.includes('@'));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

let focusTimer;

function focusCurrent() {
  if(focusTimer !== undefined) window.clearTimeout(focusTimer);
  focusTimer = window.setTimeout(() => {
    focusTimer = undefined;
    (page.value ? codeInput.value : emailInput.value)?.focus();
  }, 0);
}

async function submitEmail() {
  if(loading.value || !canSubmit.value) return;
  error.value = undefined;
  loading.value = true;
  try {
    sentCode.value = await props.popupProps.managers.appAccountManager.sendVerifyEmailCode(toRaw(props.popupProps.purpose), email.value);
    page.value = 1;
    props.popupProps.onPageChange?.(1);
    focusCurrent();
  } catch(err) {
    error.value = err?.type === 'EMAIL_INVALID' ? 'EmailSetup.InvalidEmail' : err?.type === 'EMAIL_NOT_ALLOWED' ? 'EmailSetup.BadEmail' : 'Error.AnError';
  } finally {
    loading.value = false;
  }
}

async function submitCode() {
  if(loading.value || !canSubmit.value) return;
  error.value = undefined;
  loading.value = true;
  try {
    await props.popupProps.managers.appAccountManager.verifyEmail(toRaw(props.popupProps.purpose), {
      _: 'emailVerificationCode',
      code: code.value
    });
    props.popupProps.onSuccess?.();
    props.controller.hide();
  } catch(err) {
    if(err?.type === 'EMAIL_VERIFY_EXPIRED') {
      page.value = 0;
      code.value = '';
      sentCode.value = undefined;
      props.popupProps.onPageChange?.(0);
      focusCurrent();
    } else {
      error.value = err?.type === 'CODE_INVALID' ? 'EmailSetup.WrongCode' : 'Error.AnError';
      code.value = '';
      focusCurrent();
    }
  } finally {
    loading.value = false;
  }
}

function submit() {
  return page.value ? submitCode() : submitEmail();
}

function goBack() {
  if(page.value && !loading.value) {
    page.value = 0;
    code.value = '';
    error.value = undefined;
    props.popupProps.onPageChange?.(0);
    focusCurrent();
  }
}

onMounted(focusCurrent);
onBeforeUnmount(() => {
  if(focusTimer !== undefined) window.clearTimeout(focusTimer);
  focusTimer = undefined;
  i18n.dispose?.();
});
</script>

<template lang="pug">
DsPopupLayout.email-setup-popup(:scrollable="false" gap="md" data-testid="email-setup-popup-content")
  template(#header="")
    DsStack.email-setup-header(direction="row" align="center" justify="start")
      button.btn-icon.email-setup-close(
        v-if="page || !props.popupProps.noskip"
        type="button"
        :aria-label="t(page ? 'Back' : 'Close')"
        @click="page ? goBack() : props.controller.requestClose()"
      )
        DsIcon(:name="page ? 'back' : 'close'" size="lg")
  .email-setup-illustration(aria-hidden="true") {{ page ? '✉️' : '📨' }}
  h2.email-setup-title {{ t(title) }}
  p.email-setup-subtitle {{ t(subtitle, page ? [sentCode?.email_pattern] : undefined) }}
  form.email-setup-form(autocomplete="off" @submit.prevent="submit")
    input.email-setup-input(
      v-if="!page"
      ref="emailInput"
      v-model="email"
      type="email"
      autocomplete="email"
      :placeholder="t('EmailSetup.InputCaption')"
      :disabled="loading"
      data-testid="email-setup-email"
    )
    input.email-setup-input(
      v-else=""
      ref="codeInput"
      v-model="code"
      inputmode="numeric"
      autocomplete="one-time-code"
      maxlength="6"
      :disabled="loading"
      :aria-invalid="!!error"
      data-testid="email-setup-code"
    )
    p.email-setup-error(v-if="error" role="alert" data-testid="email-setup-error") {{ t(error) }}
    DsButton(
      variant="primary"
      size="lg"
      type="submit"
      full-width
      :disabled="loading || !canSubmit"
      :loading="loading"
      test-id="email-setup-submit"
    ) {{ t(loading ? 'PleaseWait' : 'Continue') }}
</template>

<style scoped>
.email-setup-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  min-height: var(--ds-size-420);
  padding: var(--ds-space-5);
}

.email-setup-header {
  min-height: var(--ds-space-10);
}

.email-setup-close {
  width: var(--ds-space-10);
  height: var(--ds-space-10);
}

.email-setup-illustration {
  display: grid;
  place-items: center;
  min-height: var(--ds-size-120);
  font-size: var(--ds-text-5xl);
}

.email-setup-title {
  margin: var(--ds-space-1) 0 0;
  text-align: center;
}

.email-setup-subtitle {
  margin: 0 auto;
  max-width: var(--ds-size-320);
  color: var(--secondary-text-color);
  line-height: 1.4;
  text-align: center;
}

.email-setup-form {
  display: grid;
  gap: var(--ds-space-3);
  margin-top: var(--ds-space-5);
}

.email-setup-input {
  width: 100%;
  min-height: var(--ds-space-12);
  padding: var(--ds-space-3) var(--ds-space-4);
  border: var(--ds-border-width-hairline) solid var(--border-color, var(--ds-gray-35));
  border-radius: var(--ds-radius-lg);
  background: var(--secondary-bg-color);
  color: var(--text-color);
  font: inherit;
  text-align: center;
  box-sizing: border-box;
}

.email-setup-input:focus {
  border-color: var(--primary-color);
  outline: var(--ds-border-width-medium) solid color-mix(in srgb, var(--primary-color) var(--ds-pct-30), transparent);
  outline-offset: var(--ds-space-px);
}

.email-setup-error {
  margin: 0;
  color: var(--danger-color, var(--ds-color-red-soft));
  text-align: center;
}
</style>
