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
import {createManagerAccess} from '@/vue/adapters/managers';
import AuthIllustration from '@/vue/auth/AuthIllustration.vue';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';

defineProps({spec: {type: Object, required: true}});
const emit = defineEmits(['navigate', 'to-im']);
const managerAccess = createManagerAccess();
const passwordManager = managerAccess.get('passwordManager');
const accountManager = managerAccess.get('appAccountManager');
const appStateManager = managerAccess.get('appStateManager');
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const passwordInput = ref();
const resetLink = ref();
const password = ref('');
const passwordVisible = ref(false);
const passwordInvalid = ref(false);
const passwordHint = ref('');
const submitting = ref(false);
const resetLoading = ref(false);
const stateLoading = ref(false);
const nextKey = ref('Login.Next');
const stickerSize = mediaSizes.isMobile ? 100 : 130;
let state;
let fetchingState = false;
let getStateInterval;
let cancelFocus;
let disposed = false;

i18nAdapter.subscribe(() => ++languageVersion.value, i18nLifecycle);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function clearStateInterval() {
  if(getStateInterval !== undefined) {
    window.clearInterval(getStateInterval);
    getStateInterval = undefined;
  }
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
  try {
    await accountManager.deleteAccount('Forgot password');
    if(!disposed) emit('navigate', {name: 'signIn'});
  } catch(error) {
    const type = String(error.type);
    if(type === '2FA_RECENT_CONFIRM') {
      void SimpleConfirmationPopup.show({
        titleLangKey: 'Login.ResetAccountFail.Title',
        descriptionLangKey: 'Login.ResetAccountFail.TextCancelled',
        button: {langKey: 'OK'}
      });
    } else if(type.startsWith('2FA_CONFIRM_WAIT_')) {
      const waitTime = +type.replace('2FA_CONFIRM_WAIT_', '');
      void SimpleConfirmationPopup.show({
        titleLangKey: 'Login.ResetAccountFail.Title',
        descriptionLangKey: 'Login.ResetAccountFail.TextWait',
        descriptionArgs: [wrapFormattedDuration(formatDuration(waitTime))],
        button: {langKey: 'OK'}
      });
    } else {
      console.error(error);
      toastNew({langPackKey: 'Error.AnError'});
    }
  }
}

async function requestRecovery() {
  if(resetLoading.value || disposed) return;
  resetLoading.value = true;
  try {
    const response = await passwordManager.requestRecovery();
    if(!disposed) emit('navigate', {name: 'emailRecover', payload: {email_pattern: response.email_pattern}});
  } catch(error) {
    if(disposed) return;
    if(error.type === 'PASSWORD_RECOVERY_NA') await deleteForgottenAccount();
    else toastNew({langPackKey: 'Error.AnError'});
  } finally {
    if(!disposed) resetLoading.value = false;
  }
}

function renderResetLink() {
  if(resetLink.value) {
    replaceContent(resetLink.value, i18n('ForgotPassword', [anchorCallback(() => void requestRecovery())]));
  }
}

async function getState() {
  if(disposed || fetchingState) return;
  fetchingState = true;
  if(!state) {
    stateLoading.value = true;
  }
  try {
    const nextState = await passwordManager.getState();
    if(disposed) return;
    state = nextState;
    const nextHint = state.hint || '';
    if(passwordHint.value !== nextHint) {
      passwordHint.value = nextHint;
    }
  } catch(error) {
    if(!disposed) console.warn('[Auth] password state unavailable', error);
  } finally {
    fetchingState = false;
    if(!disposed && stateLoading.value) stateLoading.value = false;
  }
}

async function submit() {
  if(disposed || submitting.value) return;
  if(!password.value.length) {
    passwordInvalid.value = true;
    return;
  }
  if(!state) {
    void getState();
    return;
  }
  submitting.value = true;
  nextKey.value = 'PleaseWait';
  const value = password.value;
  let authorizationSucceeded = false;
  try {
    const response = await passwordManager.check(value, state);
    if(disposed) return;
    if(response._ === 'auth.authorization') {
      authorizationSucceeded = true;
      clearStateInterval();
      password.value = '';
      emit('to-im');
      return;
    }
    nextKey.value = response._;
  } catch(_) {
    if(disposed) return;
    passwordInvalid.value = true;
    nextKey.value = 'PASSWORD_HASH_INVALID';
    await nextTick();
    passwordInput.value?.select();
    void getState();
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
  void appStateManager.pushToState('authState', {_: 'authStatePassword'});
  renderResetLink();
  getStateInterval = window.setInterval(() => void getState(), 10000);
  void getState();
  await nextTick();
  if(passwordInput.value) cancelFocus = focusWhenConnected(passwordInput.value, () => !disposed);
});

onBeforeUnmount(() => {
  disposed = true;
  password.value = '';
  if(passwordInput.value) passwordInput.value.value = '';
  i18nLifecycle.dispose();
  cancelFocus?.();
  clearStateInterval();
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pagePassword]" data-testid="auth-password-card" :aria-busy="submitting || stateLoading")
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
      label.input-field-label(for="auth-password-input") {{ passwordHint || t('LoginPassword') }}
      input.stealthy(type="password" tabindex="-1" aria-hidden="true" autocomplete="off")
      button.toggle-visible(
        type="button"
        data-testid="auth-password-visibility"
        :aria-label="t('LoginPassword')"
        :aria-pressed="passwordVisible"
        @click="passwordVisible = !passwordVisible"
      )
        span.tgico(aria-hidden="true") {{ getIconContent(passwordVisible ? 'eye2' : 'eye1') }}
    div(:class="authStyles.forgotLink" data-testid="auth-forgot-password" ref="resetLink" :aria-disabled="resetLoading")
    button.btn-primary.btn-color-primary(type="submit" data-testid="auth-password-submit" :disabled="submitting || stateLoading")
      span {{ t(nextKey) }}
      svg.preloader-circular(v-if="submitting" xmlns="http://www.w3.org/2000/svg" viewBox="25 25 50 50" aria-hidden="true")
        circle.preloader-path(cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10")
</template>
