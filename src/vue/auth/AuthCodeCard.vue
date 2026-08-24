<script setup lang="ts">
import {onMounted, onUnmounted, ref, shallowRef, toRaw, watch} from 'vue';

import type {AuthSentCode, AuthSentCodeType, AuthSignIn} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import {i18n} from '@lib/langPack';
import {getIconContent} from '@components/icon';
import CodeInputFieldCompat from '@components/codeInputField';
import {wrapEmailPattern} from '@components/popups/emailSetup';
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
import lottieLoader from '@lib/lottie/lottieLoader';
import type LottiePlayer from '@lib/lottie/lottiePlayer';
import TrackingMonkey from '@components/monkeys/tracking';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createManagerAccess} from '@/vue/adapters/managers';
import type {CardSpec} from '@/pages/authFlow';

import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';

type Spec = Extract<CardSpec, {name: 'authCode'}>;
type SentCode = AuthSentCode.authSentCode & {phone_number?: string};

const props = defineProps<{spec: Spec}>();

const emit = defineEmits<{
  navigate: [spec: CardSpec],
  'to-im': []
}>();

const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const appStateManager = managerAccess.get('appStateManager');
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);

i18nAdapter.subscribe(() => {
  ++languageVersion.value;
}, i18nLifecycle);

const sentCode = shallowRef<SentCode>(toRaw(props.spec.payload));
const codeInputHost = ref<HTMLDivElement | null>(null);
const stickerHost = ref<HTMLDivElement | null>(null);
const sentTypeHost = ref<HTMLDivElement | null>(null);
const resetEmailHost = ref<HTMLDivElement | null>(null);
const errorHost = ref<HTMLDivElement | null>(null);
const hasResetEmailContent = ref(false);
const disposed = ref(false);

const editIcon = getIconContent('edit');
const stickerSize = mediaSizes.isMobile ? 100 : 130;

let codeInputField: CodeInputFieldCompat;
let monkey: TrackingMonkey | undefined;
let player: LottiePlayer | undefined;
let resetEmailTimer: number | undefined;
let cancelFocus: (() => void) | undefined;

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function getCodeLength(type: AuthSentCodeType) {
  return 'length' in type ? type.length : 6;
}

function setError(value: string) {
  if(errorHost.value) {
    replaceContent(errorHost.value, value);
  }
}

function clearError() {
  setError('');
}

function setResetEmailContent(node?: Node) {
  hasResetEmailContent.value = !!node;
  if(resetEmailHost.value) {
    resetEmailHost.value.replaceChildren();
    if(node) resetEmailHost.value.append(node);
  }
}

function clearResetEmailTimer() {
  if(resetEmailTimer !== undefined) {
    ctx.clearTimeout(resetEmailTimer);
    resetEmailTimer = undefined;
  }
}

function handleResetEmail() {
  const current = sentCode.value;
  void accountManager.resetLoginEmail(current.phone_number, current.phone_code_hash).then((code) => {
    if(disposed.value) return;

    if(code._ === 'auth.sentCode') {
      sentCode.value = Object.assign(code, {phone_number: current.phone_number});
      if(sentCode.value.type._ === 'auth.sentCodeTypeEmailCode') {
        updatePendingEmail(sentCode.value.type);
      } else {
        applySentCode();
      }
    } else {
      console.error(code);
      toastNew({langPackKey: 'Error.AnError'});
    }
  }).catch((err: ApiError) => {
    if(disposed.value) return;

    if(err.type.includes('TASK_ALREADY_EXISTS')) {
      void SimpleConfirmationPopup.show({
        titleLangKey: 'Login.ResetEmail.NeedPremium',
        descriptionLangKey: 'Login.ResetEmail.NeedPremiumText',
        button: {langKey: 'OK'}
      });
    } else {
      console.error(err);
      toastNew({langPackKey: 'Error.AnError'});
    }
  });
}

function updatePendingEmail(type: AuthSentCodeType.authSentCodeTypeEmailCode) {
  clearResetEmailTimer();

  if(type.reset_pending_date != null) {
    const diff = type.reset_pending_date - tsNow(true);
    if(diff <= 0 || type.reset_pending_date <= 0) {
      setResetEmailContent(i18n('Login.ResetEmail.PleaseWait'));
      handleResetEmail();
      return;
    }

    setResetEmailContent(i18n('Login.ResetEmail.Pending', [
      wrapFormattedDuration(formatDuration(diff, 2)),
      anchorCallback(handleResetEmail)
    ]));
    resetEmailTimer = ctx.setTimeout(() => updatePendingEmail(type), 30_000);
    return;
  }

  if(type.reset_available_period != null) {
    setResetEmailContent(i18n('TroubleEmail', [
      anchorCallback(() => {
        void SimpleConfirmationPopup.show({
          titleLangKey: 'Login.ResetEmail.Title',
          descriptionLangKey: 'Login.ResetEmail.Text',
          descriptionArgs: [wrapFormattedDuration(formatDuration(type.reset_available_period, 2))],
          button: {langKey: 'Login.ResetEmail.Title'}
        }).then(handleResetEmail);
      })
    ]));
  }
}

function setSentTypeContent(type: AuthSentCodeType) {
  let key: LangPackKey;
  let args: Parameters<typeof i18n>[1];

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
      break;
  }

  if(sentTypeHost.value) {
    replaceContent(sentTypeHost.value, i18n(key, args));
  }
}

async function rebuildAnimation() {
  monkey?.remove();
  monkey = undefined;
  player?.remove();
  player = undefined;
  stickerHost.value?.replaceChildren();

  if(!stickerHost.value) return;

  const type = sentCode.value.type;
  if(type._ === 'auth.sentCodeTypeFragmentSms') {
    const container = document.createElement('div');
    container.classList.add('media-sticker-wrapper');
    stickerHost.value.append(container);
    const animation = await lottieLoader.loadAnimationAsAsset({
      container,
      loop: true,
      autoplay: true,
      width: stickerSize,
      height: stickerSize
    }, 'jolly_roger');
    if(disposed.value) {
      animation.remove();
      return;
    }

    player = animation;
    await lottieLoader.waitForFirstFrame(animation);
    return;
  }

  monkey = new TrackingMonkey(codeInputField, stickerSize);
  stickerHost.value.append(monkey.container);
  await monkey.load();
}

function applySentCode() {
  const current = sentCode.value;
  codeInputField.options.length = getCodeLength(current.type);
  codeInputField.value = '';
  clearError();
  clearResetEmailTimer();
  setResetEmailContent();
  setSentTypeContent(current.type);
  void appStateManager.pushToState('authState', {_: 'authStateAuthCode', sentCode: current});
  void rebuildAnimation().catch((err) => {
    if(!disposed.value) console.warn('[Auth] code animation unavailable', err);
  });
}

async function submitCode(code: string) {
  if(disposed.value) return;

  codeInputField.disabled = true;
  const current = sentCode.value;
  const params: AuthSignIn = {
    phone_number: current.phone_number,
    phone_code_hash: current.phone_code_hash,
    phone_code: code
  };

  try {
    const response = await accountManager.signIn(params);
    if(disposed.value) return;

    switch(response._) {
      case 'auth.authorization':
        emit('to-im');
        return;
      case 'auth.authorizationSignUpRequired':
        emit('navigate', {
          name: 'signUp',
          payload: {
            phone_number: current.phone_number,
            phone_code_hash: current.phone_code_hash
          }
        });
        return;
    }
  } catch(err) {
    if(disposed.value) return;

    const type = String((err as ApiError).type);
    switch(type) {
      case 'SESSION_PASSWORD_NEEDED':
        emit('navigate', {name: 'password'});
        setTimeout(() => {
          if(!disposed.value) codeInputField.value = '';
        }, 300);
        return;
      case 'PHONE_CODE_EXPIRED':
        codeInputField.error = true;
        setError(t('PHONE_CODE_EXPIRED'));
        break;
      case 'PHONE_CODE_EMPTY':
      case 'PHONE_CODE_INVALID':
        codeInputField.error = true;
        setError(t('PHONE_CODE_INVALID'));
        break;
      default:
        codeInputField.error = true;
        setError(type);
        break;
    }

    codeInputField.value = '';
    fastRaf(() => {
      if(!disposed.value) codeInputField.input.focus();
    });
  }

  codeInputField.disabled = false;
}

function goBackToPhone() {
  emit('navigate', {name: 'signIn'});
}

watch(() => props.spec.payload, (payload) => {
  if(disposed.value || payload === sentCode.value) return;
  sentCode.value = toRaw(payload);
  if(codeInputField) applySentCode();
});

onMounted(() => {
  codeInputField = new CodeInputFieldCompat({
    length: getCodeLength(sentCode.value.type),
    onChange: clearError,
    onFill: submitCode,
    class: authStyles.codeInputField
  });
  codeInputField.input.dataset.testid = 'auth-code-input';
  codeInputHost.value?.append(codeInputField.container);
  applySentCode();
  cancelFocus = focusWhenConnected(codeInputField.input, () => !disposed.value);
});

onUnmounted(() => {
  disposed.value = true;
  i18nLifecycle.dispose();
  cancelFocus?.();
  clearResetEmailTimer();
  monkey?.remove();
  player?.remove();
  codeInputField?.cleanup();
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageAuthCode]" data-testid="auth-code-card")
  div(:class="mediaStyles.container")
    div(:class="mediaStyles.sticker" :style="{'--sticker-size': stickerSize + 'px'}" ref="stickerHost")
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']")
      div(:class="authStyles.phoneWrapper")
        h4(:class="authStyles.phone") {{ sentCode.phone_number }}
        button.btn-icon(type="button" :class="authStyles.phoneEdit" data-testid="auth-edit-phone" @click="goBackToPhone")
          span.tgico {{ editIcon }}
    div(:class="[mediaStyles.subtitle, mediaStyles.secondary, 'text-center']" ref="sentTypeHost")
  div.input-wrapper
    div(ref="codeInputHost")
    div(:class="authStyles.errorLabel" data-testid="auth-code-error" aria-live="polite" ref="errorHost")
    div(v-show="hasResetEmailContent" :class="authStyles.forgotLink" data-testid="auth-reset-email" ref="resetEmailHost")
</template>
