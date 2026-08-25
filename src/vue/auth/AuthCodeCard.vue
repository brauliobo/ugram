<script setup vapor>
import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch} from 'vue';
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
import {createManagerAccess} from '@/vue/adapters/managers';
import AuthCodeInput from '@/vue/auth/AuthCodeInput.vue';
import AuthIllustration from '@/vue/auth/AuthIllustration.vue';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';

const props = defineProps({spec: {type: Object, required: true}});
const emit = defineEmits(['navigate', 'to-im']);
const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const appStateManager = managerAccess.get('appStateManager');
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const sentCode = shallowRef(toRaw(props.spec.payload));
const codeInput = ref();
const sentTypeHost = ref();
const resetEmailHost = ref();
const codeLength = ref(getCodeLength(sentCode.value.type));
const codeValueLength = ref(0);
const codeFocused = ref(false);
const codeError = ref('');
const submitting = ref(false);
const hasResetEmailContent = ref(false);
const disposed = ref(false);
const editIcon = getIconContent('edit');
const stickerSize = mediaSizes.isMobile ? 100 : 130;
let resetEmailTimer;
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

async function handleResetEmail() {
  const current = sentCode.value;
  try {
    const code = await accountManager.resetLoginEmail(current.phone_number, current.phone_code_hash);
    if(disposed.value) return;
    if(code._ !== 'auth.sentCode') {
      console.error(code);
      toastNew({langPackKey: 'Error.AnError'});
      return;
    }
    sentCode.value = Object.assign(code, {phone_number: current.phone_number});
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
  switch(type._) {
    case 'auth.sentCodeTypeSms':
      key = 'Login.Code.SentSms';
      break;
    case 'auth.sentCodeTypeApp':
      key = 'Login.Code.SentInApp';
      break;
    case 'auth.sentCodeTypeCall':
      key = 'Login.Code.SentCall';
      break;
    case 'auth.sentCodeTypeFragmentSms': {
      key = 'PhoneNumber.Code.Fragment.Info';
      const anchor = document.createElement('a');
      setBlankToAnchor(anchor);
      anchor.href = type.url;
      args = [anchor];
      break;
    }
    case 'auth.sentCodeTypeEmailCode':
      key = 'Login.Code.SentEmail';
      args = [wrapEmailPattern(type.email_pattern)];
      updatePendingEmail(type);
      break;
    default:
      key = 'Login.Code.SentUnknown';
      args = [type._];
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
  setResetEmailContent();
  renderSentType(current.type);
  void appStateManager.pushToState('authState', {_: 'authStateAuthCode', sentCode: current});
}

async function submitCode(code) {
  if(disposed.value || submitting.value) return;
  submitting.value = true;
  const current = sentCode.value;
  try {
    const response = await accountManager.signIn({
      phone_number: current.phone_number,
      phone_code_hash: current.phone_code_hash,
      phone_code: code
    });
    if(disposed.value) return;
    if(response._ === 'auth.authorization') {
      emit('to-im');
      return;
    }
    if(response._ === 'auth.authorizationSignUpRequired') {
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
    const type = String(error.type);
    if(type === 'SESSION_PASSWORD_NEEDED') {
      emit('navigate', {name: 'password'});
      window.setTimeout(() => {
        if(!disposed.value) codeInput.value?.clear();
      }, 300);
      return;
    }
    codeError.value = type === 'PHONE_CODE_EXPIRED' ? t('PHONE_CODE_EXPIRED') :
      (type === 'PHONE_CODE_EMPTY' || type === 'PHONE_CODE_INVALID') ? t('PHONE_CODE_INVALID') : type;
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
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageAuthCode]" data-testid="auth-code-card" :aria-busy="submitting")
  div(:class="mediaStyles.container")
    div(:class="mediaStyles.sticker" :style="{'--sticker-size': stickerSize + 'px'}")
      AuthIllustration(
        :key="sentCode.type._ === 'auth.sentCodeTypeFragmentSms' ? 'jolly' : 'tracking'"
        :kind="sentCode.type._ === 'auth.sentCodeTypeFragmentSms' ? 'jolly' : 'tracking'"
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
          @click="emit('navigate', {name: 'signIn'})"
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
</template>
