<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {i18n} from '@lib/langPack';
import {getIconContent} from '@components/icon';
import {SimpleConfirmationPopup} from '@components/popups/simpleConfirmation';
import {toastNew} from '@components/toast';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import anchorCallback from '@helpers/dom/anchorCallback';
import focusWhenConnected from '@helpers/dom/focusWhenConnected';
import formatDuration from '@helpers/formatDuration';
import mediaSizes from '@helpers/mediaSizes';
import replaceContent from '@helpers/dom/replaceContent';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';

import AuthIllustration from '@/vue/auth/AuthIllustration.vue';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';
import backend from '@backend';
import {AuthAction, AuthErrorKind, AuthStepKind} from '@backend/contract/auth';

const props = defineProps({step: {type: Object, required: true}});

const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const passwordInput = ref();
const resetLink = ref();
const password = ref('');
const passwordVisible = ref(false);
const passwordInvalid = ref(false);
const submitting = ref(false);
const resetLoading = ref(false);
const nextKey = ref('Login.Next');
const stickerSize = mediaSizes.isMobile ? 100 : 130;
let cancelFocus;
let disposed = false;

i18nAdapter.subscribe(() => ++languageVersion.value, i18nLifecycle);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

async function deleteForgottenAccount() {
  try {
    await SimpleConfirmationPopup.show({
      titleLangKey: 'Login.ResetPassword.Title',
      descriptionLangKey: 'Login.ResetPassword.NoEmailText',
      button: {langKey: 'Login.ResetPassword.ResetAccount', isDanger: true}
    });
    await SimpleConfirmationPopup.show({
      titleLangKey: 'Login.ResetAccount.Title',
      descriptionLangKey: 'Login.ResetAccount.Text',
      button: {langKey: 'Login.ResetPassword.ResetAccount', isDanger: true}
    });
  } catch(_) {
    return;
  }
  const next = await backend.auth.requestAction({
    stepId: props.step.stepId,
    action: AuthAction.DELETE_ACCOUNT
  });
  if(disposed || !next?.error) return;
  if(next.error.kind === AuthErrorKind.RESET_RECENT_CONFIRM) {
    void SimpleConfirmationPopup.show({
      titleLangKey: 'Login.ResetAccountFail.Title',
      descriptionLangKey: 'Login.ResetAccountFail.TextCancelled',
      button: {langKey: 'OK'}
    });
  } else if(next.error.kind === AuthErrorKind.RESET_WAIT) {
    void SimpleConfirmationPopup.show({
      titleLangKey: 'Login.ResetAccountFail.Title',
      descriptionLangKey: 'Login.ResetAccountFail.TextWait',
      descriptionArgs: [wrapFormattedDuration(formatDuration(next.error.waitTime))],
      button: {langKey: 'OK'}
    });
  } else {
    console.error(next.error);
    toastNew({langPackKey: 'Error.AnError'});
  }
}

async function requestRecovery() {
  if(resetLoading.value || disposed) return;
  resetLoading.value = true;
  try {
    const next = await backend.auth.requestAction({
      stepId: props.step.stepId,
      action: AuthAction.RECOVER
    });
    if(disposed) return;
    if(next?.error) {
      if(next.error.kind === AuthErrorKind.RECOVERY_UNAVAILABLE) {
        await deleteForgottenAccount();
      } else {
        toastNew({langPackKey: 'Error.AnError'});
      }
    }
  } finally {
    if(!disposed) resetLoading.value = false;
  }
}

function renderResetLink() {
  if(resetLink.value) {
    replaceContent(resetLink.value, i18n('ForgotPassword', [anchorCallback(() => void requestRecovery())]));
  }
}

async function submit() {
  if(disposed || submitting.value || props.step?.loading) return;
  if(!password.value.length) {
    passwordInvalid.value = true;
    return;
  }
  submitting.value = true;
  nextKey.value = 'PleaseWait';
  const value = password.value;
  let authorizationSucceeded = false;
  try {
    const next = await backend.auth.submit({stepId: props.step.stepId, payload: {password: value}});
    if(disposed) return;
    if(next?.kind === AuthStepKind.AUTHENTICATED) {
      authorizationSucceeded = true;
      password.value = '';
      return;
    }
    if(next?.kind === AuthStepKind.PASSWORD && next.error) {
      if(next.error.kind === AuthErrorKind.INVALID_PASSWORD) {
        passwordInvalid.value = true;
        nextKey.value = 'Login.InvalidPassword';
        await nextTick();
        passwordInput.value?.select();
      } else if(next.error.kind === AuthErrorKind.FLOOD_WAIT) {
        passwordInvalid.value = false;
        nextKey.value = 'Login.Code.FloodWait';
      } else {
        passwordInvalid.value = false;
        nextKey.value = 'Error.AnError';
      }
    }
  } finally {
    if(!disposed && !authorizationSucceeded) submitting.value = false;
  }
}

function clearError() {
  passwordInvalid.value = false;
  nextKey.value = 'Login.Next';
}

watch(languageVersion, renderResetLink);

onMounted(async() => {
  renderResetLink();
  await nextTick();
  if(passwordInput.value) cancelFocus = focusWhenConnected(passwordInput.value, () => !disposed);
});

onBeforeUnmount(() => {
  disposed = true;
  password.value = '';
  if(passwordInput.value) passwordInput.value.value = '';
  i18nLifecycle.dispose();
  cancelFocus?.();
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pagePassword]" data-testid="auth-password-card" :aria-busy="submitting || step.loading")
  div(:class="mediaStyles.container")
    div(:class="mediaStyles.sticker" :style="{'--sticker-size': stickerSize + 'px'}")
      AuthIllustration(kind="password" :size="stickerSize" :visible="passwordVisible")
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']") {{ t('Login.Password.Title') }}
    div(:class="[mediaStyles.subtitle, 'text-center']") {{ t('Login.Password.Subtitle') }}
  form.input-wrapper(@submit.prevent="submit")
    div.input-field.input-field-password
      input.stealthy(type="password" tabindex="-1" aria-hidden="true" autocomplete="off")
      input#auth-password-input.input-field-input(
        ref="passwordInput"
        v-model="password"
        :type="passwordVisible ? 'text' : 'password'"
        name="notsearch_password"
        autocomplete="off"
        required
        data-testid="auth-password-input"
        :class="{error: passwordInvalid}"
        :aria-invalid="passwordInvalid"
        @input="clearError"
      )
      div.input-field-border
      label.input-field-label(for="auth-password-input") {{ step.hint || t('LoginPassword') }}
      input.stealthy(type="password" tabindex="-1" aria-hidden="true" autocomplete="off")
      button.toggle-visible(
        type="button"
        data-testid="auth-password-visibility"
        :aria-label="t('LoginPassword')"
        :aria-pressed="passwordVisible"
        @click="passwordVisible = !passwordVisible"
      )
        span.tgico(aria-hidden="true") {{ getIconContent(passwordVisible ? 'eye2' : 'eye1') }}
    div(v-if="step.canRecover || step.canResetAccount" :class="authStyles.forgotLink" data-testid="auth-forgot-password" ref="resetLink" :aria-disabled="resetLoading")
    button.btn-primary.btn-color-primary(type="submit" data-testid="auth-password-submit" :disabled="submitting || step.loading")
      span {{ t(nextKey) }}
      svg.preloader-circular(v-if="submitting" xmlns="http://www.w3.org/2000/svg" viewBox="25 25 50 50" aria-hidden="true")
        circle.preloader-path(cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10")
</template>
