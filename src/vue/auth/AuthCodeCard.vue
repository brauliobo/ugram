<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch} from 'vue';
import {i18n} from '@lib/langPack';
import {getIconContent} from '@components/icon';
import {wrapEmailPattern} from '@components/vueTabs/emailPattern';
import {SimpleConfirmationPopup} from '@components/popups/simpleConfirmation';
import {toastNew} from '@components/toast';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import anchorCallback from '@helpers/dom/anchorCallback';
import focusWhenConnected from '@helpers/dom/focusWhenConnected';
import formatDuration from '@helpers/formatDuration';
import mediaSizes from '@helpers/mediaSizes';
import replaceContent from '@helpers/dom/replaceContent';
import {fastRaf} from '@helpers/schedulers';
import tsNow from '@helpers/tsNow';
import setBlankToAnchor from '@lib/richTextProcessor/setBlankToAnchor';
import ctx from '@environment/ctx';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';

import AuthCodeInput from '@/vue/auth/AuthCodeInput.vue';
import AuthIllustration from '@/vue/auth/AuthIllustration.vue';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';
import backend from '@backend';
import {AuthResultKind, AuthStateKind, SentCodeDeliveryKind, SentCodeKind} from '@backend/model';

const props = defineProps({spec: {type: Object, required: true}});
const emit = defineEmits(['navigate', 'to-im']);

const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const sentCode = shallowRef(toRaw(props.spec.payload));
const codeInput = ref();
const sentTypeHost = ref();
const resetEmailHost = ref();
const resendHost = ref();
const codeLength = ref(getCodeLength(sentCode.value.type));
const codeValueLength = ref(0);
const codeFocused = ref(false);
const codeError = ref('');
const submitting = ref(false);
const hasResetEmailContent = ref(false);
const hasResendContent = ref(false);
const resending = ref(false);
const missingCodeReported = ref(false);
const disposed = ref(false);
const editIcon = getIconContent('edit');
const stickerSize = mediaSizes.isMobile ? 100 : 130;
const isFragmentSms = computed(() => backend.model.auth.sentCodeDeliveryKind(sentCode.value?.type) === SentCodeDeliveryKind.FRAGMENT_SMS);
let resetEmailTimer;
let resendTimer;
let resendAvailableAt = 0;
let cancelFocus;

i18nAdapter.subscribe(() => ++languageVersion.value, i18nLifecycle);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function getCodeLength(type) {
  return 'length' in type ? type.length : 6;
}

function clearError() {
  codeError.value = '';
}

function setResetEmailContent(node) {
  hasResetEmailContent.value = !!node;
  resetEmailHost.value?.replaceChildren(...(node ? [node] : []));
}

function clearResetEmailTimer() {
  if(resetEmailTimer !== undefined) {
    ctx.clearTimeout(resetEmailTimer);
    resetEmailTimer = undefined;
  }
}

function setResendContent(node) {
  hasResendContent.value = !!node;
  resendHost.value?.replaceChildren(...(node ? [node] : []));
}

function clearResendTimer() {
  if(resendTimer !== undefined) {
    ctx.clearTimeout(resendTimer);
    resendTimer = undefined;
  }
}

function resendWaitTime() {
  return Math.max(0, resendAvailableAt - tsNow(true));
}

function renderResendAction() {
  clearResendTimer();
  const current = sentCode.value;
  if(!current?.next_type) {
    if(missingCodeReported.value) {
      setResendContent(i18n('Login.Code.Reported'));
    } else {
      setResendContent(i18n('Login.Code.NoCode', [anchorCallback(() => void reportMissingCode())]));
    }
    return;
  }
  const waitTime = resendWaitTime();
  if(waitTime) {
    setResendContent(i18n('Login.Code.ResendIn', [wrapFormattedDuration(formatDuration(waitTime, 2))]));
    resendTimer = ctx.setTimeout(renderResendAction, 1000);
  } else {
    setResendContent(i18n('Login.Code.Resend', [anchorCallback(() => void resendCode())]));
  }
}

function setCodeErrorFromAuthError(error) {
  const mapped = backend.model.auth.mapAuthCodeError(error);
  switch(mapped.kind) {
    case 'flood':
      codeError.value = t('Login.Code.FloodWait');
      resendAvailableAt = tsNow(true) + mapped.waitTime;
      renderResendAction();
      break;
    case 'phoneFlood':
      codeError.value = t('Login.Code.PhoneFlood');
      break;
    case 'phoneBanned':
      codeError.value = t('Login.Code.PhoneBanned');
      break;
    case 'invalidPhone':
      codeError.value = t('Login.Code.PhoneInvalid');
      break;
    case 'unavailable':
      codeError.value = t('Login.Code.ResendUnavailable');
      break;
    default:
      codeError.value = t('Error.AnError');
      break;
  }
}

async function resendCode() {
  if(disposed.value || resending.value || !sentCode.value.next_type || resendWaitTime()) return;
  resending.value = true;
  clearError();
  const current = sentCode.value;
  try {
    const code = await backend.account.resendSignInCode(current.phone_number, current.phone_code_hash);
    if(disposed.value) return;
    const codeKind = backend.model.auth.sentCodeKind(code);
    if(codeKind === SentCodeKind.SUCCESS && backend.model.auth.resultKind(code.authorization) === AuthResultKind.AUTHORIZED) {
      emit('to-im');
      return;
    }
    if(codeKind !== SentCodeKind.SENT) {
      setCodeErrorFromAuthError(backend.model.auth.resultTypeName(code));
      return;
    }
    sentCode.value = code;
    missingCodeReported.value = false;
    applySentCode();
  } catch(error) {
    if(!disposed.value) setCodeErrorFromAuthError(error);
  } finally {
    if(!disposed.value) resending.value = false;
  }
}

async function reportMissingCode() {
  if(disposed.value || missingCodeReported.value || resending.value) return;
  const current = sentCode.value;
  try {
    await backend.account.reportMissingSignInCode(current.phone_number, current.phone_code_hash);
    if(disposed.value) return;
    missingCodeReported.value = true;
    renderResendAction();
  } catch(error) {
    if(!disposed.value) setCodeErrorFromAuthError(error);
  }
}

async function editPhone() {
  if(disposed.value) return;
  const current = sentCode.value;
  try {
    await backend.account.cancelSignInCode(current.phone_number, current.phone_code_hash);
  } catch(_) {
    // Leaving the code card must not strand the auth flow on a transient error.
  }
  if(!disposed.value) emit('navigate', {name: 'signIn'});
}

async function handleResetEmail() {
  const current = sentCode.value;
  try {
    const code = await backend.account.resetLoginEmail(current.phone_number, current.phone_code_hash);
    if(disposed.value) return;
    if(backend.model.auth.sentCodeKind(code) !== SentCodeKind.SENT) {
      console.error(code);
      toastNew({langPackKey: 'Error.AnError'});
      return;
    }
    sentCode.value = backend.model.auth.attachAuthCodePhone(code, current.phone_number);
    applySentCode();
  } catch(error) {
    if(disposed.value) return;
    if(String(error.type).includes('TASK_ALREADY_EXISTS')) {
      void SimpleConfirmationPopup.show({
        titleLangKey: 'Login.ResetEmail.NeedPremium',
        descriptionLangKey: 'Login.ResetEmail.NeedPremiumText',
        button: {langKey: 'OK'}
      });
    } else {
      console.error(error);
      toastNew({langPackKey: 'Error.AnError'});
    }
  }
}

function updatePendingEmail(type) {
  clearResetEmailTimer();
  if(type.reset_pending_date != null) {
    const diff = type.reset_pending_date - tsNow(true);
    if(diff <= 0 || type.reset_pending_date <= 0) {
      setResetEmailContent(i18n('Login.ResetEmail.PleaseWait'));
      void handleResetEmail();
      return;
    }
    setResetEmailContent(i18n('Login.ResetEmail.Pending', [
      wrapFormattedDuration(formatDuration(diff, 2)),
      anchorCallback(() => void handleResetEmail())
    ]));
    resetEmailTimer = ctx.setTimeout(() => updatePendingEmail(type), 30000);
    return;
  }
  if(type.reset_available_period != null) {
    setResetEmailContent(i18n('TroubleEmail', [anchorCallback(() => {
      void SimpleConfirmationPopup.show({
        titleLangKey: 'Login.ResetEmail.Title',
        descriptionLangKey: 'Login.ResetEmail.Text',
        descriptionArgs: [wrapFormattedDuration(formatDuration(type.reset_available_period, 2))],
        button: {langKey: 'Login.ResetEmail.Title'}
      }).then(handleResetEmail);
    })]));
  }
}

function renderSentType(type) {
  let key;
  let args;
  switch(backend.model.auth.sentCodeDeliveryKind(type)) {
    case SentCodeDeliveryKind.SMS:
      key = 'Login.Code.SentSms';
      break;
    case SentCodeDeliveryKind.APP:
      key = 'Login.Code.SentInApp';
      break;
    case SentCodeDeliveryKind.CALL:
    case SentCodeDeliveryKind.FLASH_CALL:
    case SentCodeDeliveryKind.MISSED_CALL:
      key = 'Login.Code.SentCall';
      break;
    case SentCodeDeliveryKind.FIREBASE_SMS:
    case SentCodeDeliveryKind.SMS_WORD:
    case SentCodeDeliveryKind.SMS_PHRASE:
      key = 'Login.Code.SentSms';
      break;
    case SentCodeDeliveryKind.FRAGMENT_SMS: {
      key = 'PhoneNumber.Code.Fragment.Info';
      const anchor = document.createElement('a');
      setBlankToAnchor(anchor);
      anchor.href = type.url;
      args = [anchor];
      break;
    }
    case SentCodeDeliveryKind.EMAIL_CODE:
      key = 'Login.Code.SentEmail';
      args = [wrapEmailPattern(type.email_pattern)];
      updatePendingEmail(type);
      break;
    default:
      key = 'Login.Code.SentUnknown';
      args = [backend.model.auth.sentCodeTypeName(type)];
  }
  if(sentTypeHost.value) replaceContent(sentTypeHost.value, i18n(key, args));
}

function applySentCode() {
  const current = sentCode.value;
  codeLength.value = getCodeLength(current.type);
  codeInput.value?.clear();
  codeValueLength.value = 0;
  clearError();
  clearResetEmailTimer();
  const timeout = Number(current.timeout) || 0;
  resendAvailableAt = tsNow(true) + timeout;
  setResetEmailContent();
  renderSentType(current.type);
  renderResendAction();
  void backend.settings.pushToState('authState', backend.model.auth.createState(AuthStateKind.AUTH_CODE, {sentCode: current}));
}

async function submitCode(code) {
  if(disposed.value || submitting.value) return;
  submitting.value = true;
  const current = sentCode.value;
  try {
    const toEmail = backend.model.auth.sentCodeDeliveryKind(current.type) === SentCodeDeliveryKind.EMAIL_CODE;
    const response = await backend.account.signIn({
      phone_number: current.phone_number,
      phone_code_hash: current.phone_code_hash,
      ...(toEmail ? {email_verification: backend.model.input.emailVerificationCode(code)} : {phone_code: code})
    });
    if(disposed.value) return;
    const responseKind = backend.model.auth.resultKind(response);
    if(responseKind === AuthResultKind.AUTHORIZED) {
      emit('to-im');
      return;
    }
    if(responseKind === AuthResultKind.SIGN_UP_REQUIRED) {
      emit('navigate', {
        name: 'signUp',
        payload: {
          phone_number: current.phone_number,
          phone_code_hash: current.phone_code_hash
        }
      });
    }
  } catch(error) {
    if(disposed.value) return;
    const mapped = backend.model.auth.mapAuthCodeError(error);
    if(mapped.kind === 'passwordNeeded') {
      emit('navigate', {name: 'password'});
      window.setTimeout(() => {
        if(!disposed.value) codeInput.value?.clear();
      }, 300);
      return;
    }
    codeError.value = mapped.kind === 'expired' ? t('PHONE_CODE_EXPIRED') :
      mapped.kind === 'invalidCode' ? t('PHONE_CODE_INVALID') : t('Error.AnError');
    codeInput.value?.clear();
    codeValueLength.value = 0;
    fastRaf(() => {
      if(!disposed.value) codeInput.value?.focus();
    });
  } finally {
    if(!disposed.value) submitting.value = false;
  }
}

function onCodeChange(value) {
  codeValueLength.value = value.length;
  clearError();
}

watch(() => props.spec.payload, (payload) => {
  if(disposed.value || payload === sentCode.value) return;
  sentCode.value = toRaw(payload);
  applySentCode();
});

watch(languageVersion, () => {
  if(!disposed.value) renderSentType(sentCode.value.type);
});

onMounted(async() => {
  applySentCode();
  await nextTick();
  const input = codeInput.value?.input;
  if(input) cancelFocus = focusWhenConnected(input, () => !disposed.value);
});

onBeforeUnmount(() => {
  disposed.value = true;
  i18nLifecycle.dispose();
  cancelFocus?.();
  clearResetEmailTimer();
  clearResendTimer();
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageAuthCode]" data-testid="auth-code-card" :aria-busy="submitting || resending")
  div(:class="mediaStyles.container")
    div(:class="mediaStyles.sticker" :style="{'--sticker-size': stickerSize + 'px'}")
      AuthIllustration(
        :key="isFragmentSms ? 'jolly' : 'tracking'"
        :kind="isFragmentSms ? 'jolly' : 'tracking'"
        :size="stickerSize"
        :value-length="codeValueLength"
        :code-length="codeLength"
        :focused="codeFocused"
      )
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']")
      div(:class="authStyles.phoneWrapper")
        h4(:class="authStyles.phone" dir="ltr") {{ sentCode.phone_number }}
        button.btn-icon(
          type="button"
          :class="authStyles.phoneEdit"
          data-testid="auth-edit-phone"
          :aria-label="t('Edit')"
          @click="editPhone"
        )
          span.tgico {{ editIcon }}
    div(:class="[mediaStyles.subtitle, mediaStyles.secondary, 'text-center']" ref="sentTypeHost")
  div.input-wrapper
    AuthCodeInput(
      ref="codeInput"
      :length="codeLength"
      :disabled="submitting"
      :error="!!codeError"
      :label="t('Code')"
      test-id="auth-code-input"
      :class-name="authStyles.codeInputField"
      @change="onCodeChange"
      @fill="submitCode"
      @focus="codeFocused = true"
      @blur="codeFocused = false"
    )
    div(:class="authStyles.errorLabel" data-testid="auth-code-error" aria-live="polite") {{ codeError }}
    div(v-show="hasResetEmailContent" :class="authStyles.forgotLink" data-testid="auth-reset-email" ref="resetEmailHost")
    div(v-show="hasResendContent" :class="authStyles.resendLink" data-testid="auth-resend-code" ref="resendHost")
</template>
