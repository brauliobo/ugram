<script setup lang="ts">
import {onMounted, onUnmounted, ref} from 'vue';

import type {AccountPassword} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import {i18n} from '@lib/langPack';
import PasswordInputField from '@components/passwordInputField';
import PasswordMonkey from '@components/monkeys/password';
import {SimpleConfirmationPopup} from '@components/popups/simpleConfirmation';
import {toastNew} from '@components/toast';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import anchorCallback from '@helpers/dom/anchorCallback';
import focusWhenConnected from '@helpers/dom/focusWhenConnected';
import formatDuration from '@helpers/formatDuration';
import htmlToSpan from '@helpers/dom/htmlToSpan';
import mediaSizes from '@helpers/mediaSizes';
import replaceContent from '@helpers/dom/replaceContent';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createManagerAccess} from '@/vue/adapters/managers';
import type {CardSpec} from '@/pages/authFlow';

import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';

type Spec = Extract<CardSpec, {name: 'password'}>;

defineProps<{spec: Spec}>();

const emit = defineEmits<{
  navigate: [spec: CardSpec],
  'to-im': []
}>();

const managerAccess = createManagerAccess();
const passwordManager = managerAccess.get('passwordManager');
const accountManager = managerAccess.get('appAccountManager');
const appStateManager = managerAccess.get('appStateManager');
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);

i18nAdapter.subscribe(() => {
  ++languageVersion.value;
}, i18nLifecycle);

const passwordMount = ref<HTMLDivElement | null>(null);
const monkeyMount = ref<HTMLDivElement | null>(null);
const resetLinkMount = ref<HTMLDivElement | null>(null);
const submitting = ref(false);
const resetLoading = ref(false);
const stateLoading = ref(false);
const nextKey = ref<LangPackKey>('Login.Next');
const stickerSize = mediaSizes.isMobile ? 100 : 130;

let passwordInputField: PasswordInputField;
let passwordInput: HTMLInputElement;
let monkey: PasswordMonkey | undefined;
let state: AccountPassword | undefined;
let getStateInterval: number | undefined;
let cancelFocus: (() => void) | undefined;
let disposed = false;

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function clearStateInterval() {
  if(getStateInterval !== undefined) {
    clearInterval(getStateInterval);
    getStateInterval = undefined;
  }
}

async function deleteForgottenAccount() {
  try {
    await SimpleConfirmationPopup.show({
      titleLangKey: 'Login.ResetPassword.Title',
      descriptionLangKey: 'Login.ResetPassword.NoEmailText',
      button: {
        langKey: 'Login.ResetPassword.ResetAccount',
        isDanger: true
      }
    });
    await SimpleConfirmationPopup.show({
      titleLangKey: 'Login.ResetAccount.Title',
      descriptionLangKey: 'Login.ResetAccount.Text',
      button: {
        langKey: 'Login.ResetPassword.ResetAccount',
        isDanger: true
      }
    });
  } catch{
    return;
  }

  try {
    await accountManager.deleteAccount('Forgot password');
    emit('navigate', {name: 'signIn'});
  } catch(err) {
    const type = (err as ApiError).type;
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
      console.error(err);
      toastNew({langPackKey: 'Error.AnError'});
    }
  }
}

async function requestRecovery() {
  if(resetLoading.value || disposed) return;

  resetLoading.value = true;
  try {
    const response = await passwordManager.requestRecovery();
    if(disposed) return;
    emit('navigate', {name: 'emailRecover', payload: {email_pattern: response.email_pattern}});
  } catch(err) {
    if(disposed) return;

    if((err as ApiError).type === 'PASSWORD_RECOVERY_NA') {
      await deleteForgottenAccount();
    } else {
      toastNew({langPackKey: 'Error.AnError'});
    }
  } finally {
    if(!disposed) resetLoading.value = false;
  }
}

function renderResetLink() {
  if(!resetLinkMount.value) return;
  replaceContent(resetLinkMount.value, i18n('ForgotPassword', [anchorCallback(() => {
    void requestRecovery();
  })]));
}

async function getState() {
  if(disposed || stateLoading.value) return;

  stateLoading.value = true;
  try {
    const nextState = await passwordManager.getState();
    if(disposed) return;
    state = nextState;
    if(state.hint) {
      replaceContent(passwordInputField.label, htmlToSpan(wrapEmojiText(state.hint)));
    } else {
      passwordInputField.setLabel();
    }
  } catch(err) {
    if(!disposed) console.warn('[Auth] password state unavailable', err);
  } finally {
    stateLoading.value = false;
  }
}

async function submit() {
  if(disposed || submitting.value || !passwordInput) return;

  if(!passwordInput.value.length) {
    passwordInput.classList.add('error');
    return;
  }

  if(!state) {
    void getState();
    return;
  }

  submitting.value = true;
  passwordInput.disabled = true;
  nextKey.value = 'PleaseWait';

  const value = passwordInput.value;
  passwordInputField.setValueSilently('' + Math.random());
  passwordInputField.setValueSilently(value);
  let authorizationSucceeded = false;

  try {
    const response = await passwordManager.check(value, state);
    if(disposed) return;

    if(response._ === 'auth.authorization') {
      authorizationSucceeded = true;
      clearStateInterval();
      monkey?.remove();
      emit('to-im');
      return;
    }

    nextKey.value = response._ as LangPackKey;
  } catch{
    if(disposed) return;
    passwordInput.classList.add('error');
    nextKey.value = 'PASSWORD_HASH_INVALID';
    passwordInput.select();
    void getState();
  } finally {
    if(!disposed && !authorizationSucceeded) {
      submitting.value = false;
      passwordInput.disabled = false;
    }
  }
}

function onKeypress(event: KeyboardEvent) {
  passwordInput.classList.remove('error');
  nextKey.value = 'Login.Next';
  if(event.key === 'Enter') {
    void submit();
  }
}

onMounted(() => {
  void appStateManager.pushToState('authState', {_: 'authStatePassword'});

  passwordInputField = new PasswordInputField({
    label: 'LoginPassword',
    name: 'password'
  });
  passwordInput = passwordInputField.input as HTMLInputElement;
  passwordInput.dataset.testid = 'auth-password-input';
  passwordInput.addEventListener('keypress', onKeypress);
  passwordMount.value?.append(passwordInputField.container);

  monkey = new PasswordMonkey(passwordInputField, stickerSize);
  monkeyMount.value?.append(monkey.container);
  void monkey.load().catch((err) => {
    if(!disposed) console.warn('[Auth] password animation unavailable', err);
  });

  renderResetLink();
  getStateInterval = window.setInterval((): void => {
    void getState();
  }, 10e3);
  void getState();
  cancelFocus = focusWhenConnected(passwordInput, () => !disposed);
});

onUnmounted(() => {
  disposed = true;
  i18nLifecycle.dispose();
  cancelFocus?.();
  clearStateInterval();
  passwordInput?.removeEventListener('keypress', onKeypress);
  monkey?.remove();
  passwordInputField?.container.remove();
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pagePassword]" data-testid="auth-password-card")
  div(:class="mediaStyles.container")
    div(:class="mediaStyles.sticker" :style="{'--sticker-size': stickerSize + 'px'}" ref="monkeyMount")
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']") {{ t('Login.Password.Title') }}
    div(:class="[mediaStyles.subtitle, 'text-center']") {{ t('Login.Password.Subtitle') }}
  div.input-wrapper
    div(ref="passwordMount")
    div(:class="authStyles.forgotLink" data-testid="auth-forgot-password" ref="resetLinkMount")
    button.btn-primary.btn-color-primary(type="button" data-testid="auth-password-submit" :disabled="submitting" @click="submit")
      span {{ t(nextKey) }}
      svg.preloader-circular(v-if="submitting" xmlns="http://www.w3.org/2000/svg" viewBox="25 25 50 50")
        circle.preloader-path(cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10")
</template>
