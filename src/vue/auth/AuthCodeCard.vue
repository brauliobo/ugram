<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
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
import {AuthAction, AuthCodeDelivery, AuthErrorKind, AuthStepKind} from '@backend/contract/auth';

const props = defineProps({step: {type: Object, required: true}});

const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const codeInput = ref();
const sentTypeHost = ref();
const resetEmailHost = ref();
const resendHost = ref();
const codeLength = ref(props.step.length || 6);
const codeValueLength = ref(0);
const codeFocused = ref(false);
const codeError = ref('');
const submitting = ref(false);
const hasResetEmailContent = ref(false);
const hasResendContent = ref(false);
const resending = ref(false);
const disposed = ref(false);
const editIcon = getIconContent('edit');
const stickerSize = mediaSizes.isMobile ? 100 : 130;
const isFragmentSms = computed(() => props.step?.delivery === AuthCodeDelivery.EXTERNAL_LINK);
let resetEmailTimer;
let resendTimer;
let resendAvailableAt = 0;
let cancelFocus;

i18nAdapter.subscribe(() => ++languageVersion.value, i18nLifecycle);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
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

function renderResendAction(step = props.step) {
  clearResendTimer();
  if(!step?.canResend) {
    if(step?.missingCodeReported) {
      setResendContent(i18n('Login.Code.Reported'));
    } else {
      setResendContent(i18n('Login.Code.NoCode', [anchorCallback(() => void reportMissingCode())]));
    }
    return;
  }
  const waitTime = resendWaitTime();
  if(waitTime) {
    setResendContent(i18n('Login.Code.ResendIn', [wrapFormattedDuration(formatDuration(waitTime, 2))]));
    resendTimer = ctx.setTimeout(() => renderResendAction(props.step), 1000);
  } else {
    setResendContent(i18n('Login.Code.Resend', [anchorCallback(() => void resendCode())]));
  }
}

function setCodeErrorFromAuthError(error, nextResendAt) {
  switch(error?.kind) {
    case AuthErrorKind.FLOOD_WAIT:
      codeError.value = t('Login.Code.FloodWait');
      resendAvailableAt = nextResendAt ?? (tsNow(true) + (error.waitTime || 0));
      renderResendAction(props.step);
      break;
    case AuthErrorKind.PHONE_FLOOD:
      codeError.value = t('Login.Code.PhoneFlood');
      break;
    case AuthErrorKind.PHONE_BANNED:
      codeError.value = t('Login.Code.PhoneBanned');
      break;
    case AuthErrorKind.INVALID_IDENTIFIER:
      codeError.value = t('Login.Code.PhoneInvalid');
      break;
    case AuthErrorKind.RESEND_UNAVAILABLE:
      codeError.value = t('Login.Code.ResendUnavailable');
      break;
    default:
      codeError.value = t('Error.AnError');
      break;
  }
}

async function resendCode() {
  const current = props.step;
  if(disposed.value || resending.value || !current.canResend || resendWaitTime()) return;
  resending.value = true;
  clearError();
  try {
    const next = await backend.auth.requestAction({stepId: current.stepId, action: AuthAction.RESEND});
    if(disposed.value) return;
    if(next?.kind === AuthStepKind.CODE && next.error) {
      setCodeErrorFromAuthError(next.error, next.resendAt);
    }
  } finally {
    if(!disposed.value) resending.value = false;
  }
}

async function reportMissingCode() {
  const current = props.step;
  if(disposed.value || current.missingCodeReported || resending.value) return;
  const next = await backend.auth.requestAction({stepId: current.stepId, action: AuthAction.REPORT_MISSING});
  if(disposed.value) return;
  if(next?.kind === AuthStepKind.CODE && next.error) {
    setCodeErrorFromAuthError(next.error, next.resendAt);
  }
}

async function editPhone() {
  if(disposed.value) return;
  await backend.auth.requestAction({stepId: props.step.stepId, action: AuthAction.CANCEL});
}

async function handleResetEmail() {
  const next = await backend.auth.requestAction({stepId: props.step.stepId, action: AuthAction.RESET_EMAIL});
  if(disposed.value) return;
  if(next?.error) {
    if(next.error.kind === AuthErrorKind.RESET_EMAIL_NEED_PREMIUM) {
      void SimpleConfirmationPopup.show({
        titleLangKey: 'Login.ResetEmail.NeedPremium',
        descriptionLangKey: 'Login.ResetEmail.NeedPremiumText',
        button: {langKey: 'OK'}
      });
    } else {
      console.error(next.error);
      toastNew({langPackKey: 'Error.AnError'});
    }
  }
}

function updatePendingEmail(step) {
  clearResetEmailTimer();
  if(step.resetPendingAt != null) {
    const diff = step.resetPendingAt - tsNow(true);
    if(diff <= 0 || step.resetPendingAt <= 0) {
      setResetEmailContent(i18n('Login.ResetEmail.PleaseWait'));
      void handleResetEmail();
      return;
    }
    setResetEmailContent(i18n('Login.ResetEmail.Pending', [
      wrapFormattedDuration(formatDuration(diff, 2)),
      anchorCallback(() => void handleResetEmail())
    ]));
    resetEmailTimer = ctx.setTimeout(() => updatePendingEmail(props.step), 30000);
    return;
  }
  if(step.resetAvailablePeriod != null) {
    setResetEmailContent(i18n('TroubleEmail', [anchorCallback(() => {
      void SimpleConfirmationPopup.show({
        titleLangKey: 'Login.ResetEmail.Title',
        descriptionLangKey: 'Login.ResetEmail.Text',
        descriptionArgs: [wrapFormattedDuration(formatDuration(step.resetAvailablePeriod, 2))],
        button: {langKey: 'Login.ResetEmail.Title'}
      }).then(handleResetEmail);
    })]));
  }
}

function renderSentType(step = props.step) {
  let key;
  let args;
  switch(step.delivery) {
    case AuthCodeDelivery.SMS:
      key = 'Login.Code.SentSms';
      break;
    case AuthCodeDelivery.APP:
      key = 'Login.Code.SentInApp';
      break;
    case AuthCodeDelivery.CALL:
      key = 'Login.Code.SentCall';
      break;
    case AuthCodeDelivery.EXTERNAL_LINK: {
      key = 'PhoneNumber.Code.Fragment.Info';
      const anchor = document.createElement('a');
      setBlankToAnchor(anchor);
      anchor.href = step.deliveryUrl;
      args = [anchor];
      break;
    }
    case AuthCodeDelivery.EMAIL:
      key = 'Login.Code.SentEmail';
      args = [wrapEmailPattern(step.emailPattern)];
      updatePendingEmail(step);
      break;
    default:
      key = 'Login.Code.SentUnknown';
      args = [step.deliveryLabel || 'unknown'];
  }
  if(sentTypeHost.value) replaceContent(sentTypeHost.value, i18n(key, args));
}

function applyStep(step = props.step) {
  codeLength.value = step.length || 6;
  codeInput.value?.clear();
  codeValueLength.value = 0;
  clearError();
  clearResetEmailTimer();
  resendAvailableAt = Number(step.resendAt) || 0;
  setResetEmailContent();
  renderSentType(step);
  renderResendAction(step);
}

async function submitCode(code) {
  if(disposed.value || submitting.value) return;
  submitting.value = true;
  try {
    const next = await backend.auth.submit({stepId: props.step.stepId, payload: {code}});
    if(disposed.value) return;
    if(next?.kind === AuthStepKind.CODE && next.error) {
      codeError.value = next.error.kind === AuthErrorKind.CODE_EXPIRED ? t('PHONE_CODE_EXPIRED') :
        next.error.kind === AuthErrorKind.INVALID_CODE ? t('PHONE_CODE_INVALID') : t('Error.AnError');
      codeInput.value?.clear();
      codeValueLength.value = 0;
      fastRaf(() => {
        if(!disposed.value) codeInput.value?.focus();
      });
    }
  } finally {
    if(!disposed.value) submitting.value = false;
  }
}

function onCodeChange(value) {
  codeValueLength.value = value.length;
  clearError();
}

watch(() => props.step, (next, prev) => {
  if(disposed.value || !next || next.kind !== AuthStepKind.CODE || next.isPasswordRecovery) return;
  if(next.error) return;
  if(
    next.delivery !== prev?.delivery ||
    next.targetDisplay !== prev?.targetDisplay ||
    next.canResend !== prev?.canResend ||
    next.missingCodeReported !== prev?.missingCodeReported ||
    next.resetPendingAt !== prev?.resetPendingAt ||
    next.resetAvailablePeriod !== prev?.resetAvailablePeriod ||
    next.resendAt !== prev?.resendAt ||
    next.emailPattern !== prev?.emailPattern ||
    next.length !== prev?.length
  ) {
    applyStep(next);
  }
});

watch(languageVersion, () => {
  if(!disposed.value) renderSentType(props.step);
});

onMounted(async() => {
  applyStep(props.step);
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
        h4(:class="authStyles.phone" dir="ltr") {{ step.targetDisplay }}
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
