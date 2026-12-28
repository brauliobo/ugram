<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, toRaw} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import styles from './emailSetupPopup.module.scss';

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

const closeIcon = getIconContent('close');
const backIcon = getIconContent('back');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="email-setup-popup-content")
  header(:class="styles.header")
    button.btn-icon(v-if="page || !props.popupProps.noskip" type="button" :aria-label="t(page ? 'Back' : 'Close')" @click="page ? goBack() : props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ page ? backIcon : closeIcon }}
  div(:class="styles.illustration" aria-hidden="true") {{ page ? '✉️' : '📨' }}
  h2(:class="styles.title") {{ t(title) }}
  p(:class="styles.subtitle") {{ t(subtitle, page ? [sentCode?.email_pattern] : undefined) }}
  form(:class="styles.form" autocomplete="off" @submit.prevent="submit")
    input(v-if="!page" ref="emailInput" v-model="email" type="email" autocomplete="email" :placeholder="t('EmailSetup.InputCaption')" :disabled="loading" :class="styles.input" data-testid="email-setup-email")
    input(v-else ref="codeInput" v-model="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" :disabled="loading" :class="styles.input" :aria-invalid="!!error" data-testid="email-setup-code")
    p(v-if="error" :class="styles.error" role="alert" data-testid="email-setup-error") {{ t(error) }}
    button.btn-primary(type="submit" :disabled="loading || !canSubmit" data-testid="email-setup-submit") {{ t(loading ? 'PleaseWait' : 'Continue') }}
</template>
