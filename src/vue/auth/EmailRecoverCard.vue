<script setup lang="ts">
import {onMounted, onUnmounted, ref} from 'vue';

import CodeInputFieldCompat from '@components/codeInputField';
import {wrapEmailPattern} from '@components/popups/emailSetup';
import I18n, {i18n} from '@lib/langPack';
import focusWhenConnected from '@helpers/dom/focusWhenConnected';
import lottieLoader from '@lib/lottie/lottieLoader';
import LottiePlayer from '@lib/lottie/lottiePlayer';
import mediaSizes from '@helpers/mediaSizes';
import replaceContent from '@helpers/dom/replaceContent';
import {createManagerAccess} from '@/vue/adapters/managers';
import type {CardSpec} from '@/pages/authFlow';

import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';

type Spec = Extract<CardSpec, {name: 'emailRecover'}>;

const props = defineProps<{spec: Spec}>();

const emit = defineEmits<{
  navigate: [spec: CardSpec],
  'to-im': []
}>();

const passwordManager = createManagerAccess().get('passwordManager');
const stickerMount = ref<HTMLDivElement | null>(null);
const codeMount = ref<HTMLDivElement | null>(null);
const subtitleMount = ref<HTMLDivElement | null>(null);
const errorText = ref('');
const submitting = ref(false);
const stickerSize = mediaSizes.isMobile ? 100 : 130;

let codeInputField: CodeInputFieldCompat;
let animation: LottiePlayer | undefined;
let cancelFocus: (() => void) | undefined;
let disposed = false;

function renderSubtitle() {
  if(!subtitleMount.value) return;

  replaceContent(subtitleMount.value, i18n('Login.ResetPassword.Subtitle', [
    wrapEmailPattern(props.spec.payload.email_pattern)
  ]));
}

async function submitCode(code: string) {
  if(disposed || submitting.value) return;

  submitting.value = true;
  codeInputField.disabled = true;

  try {
    await passwordManager.confirmPasswordResetEmail(code);
    if(!disposed) emit('to-im');
  } catch(err) {
    if(disposed) return;

    codeInputField.error = true;
    codeInputField.value = '';
    errorText.value = (err as ApiError).type === 'CODE_INVALID' ?
      I18n.format('PHONE_CODE_INVALID', true) : I18n.format('Error.AnError', true);
  } finally {
    if(!disposed) {
      submitting.value = false;
      codeInputField.disabled = false;
    }
  }
}

function clearError() {
  codeInputField.error = false;
  errorText.value = '';
}

onMounted(() => {
  renderSubtitle();

  codeInputField = new CodeInputFieldCompat({
    length: 6,
    onChange: clearError,
    onFill: submitCode
  });
  codeInputField.input.dataset.testid = 'auth-email-recover-code-input';
  codeMount.value?.append(codeInputField.container);
  cancelFocus = focusWhenConnected(codeInputField.input, () => !disposed);

  if(stickerMount.value) {
    void lottieLoader.loadAnimationAsAsset({
      container: stickerMount.value,
      loop: false,
      autoplay: true,
      width: stickerSize,
      height: stickerSize
    }, 'Mailbox').then((loaded) => {
      if(disposed) {
        loaded.remove();
        return;
      }

      animation = loaded;
    }).catch((err) => {
      if(!disposed) console.warn('[Auth] recovery animation unavailable', err);
    });
  }
});

onUnmounted(() => {
  disposed = true;
  cancelFocus?.();
  animation?.remove();
  codeInputField?.cleanup();
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageEmailRecover]" data-testid="auth-email-recover-card")
  div(:class="mediaStyles.container")
    div(:class="mediaStyles.sticker" :style="{'--sticker-size': stickerSize + 'px'}" ref="stickerMount")
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']") {{ i18n('Login.ResetPassword.Title') }}
    div(:class="[mediaStyles.subtitle, 'text-center']" ref="subtitleMount")
  div.input-wrapper
    div(ref="codeMount")
    div(:class="authStyles.errorLabel" data-testid="auth-email-recover-error") {{ errorText }}
    button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="auth-email-recover-cancel" :disabled="submitting" @click="emit('navigate', {name: 'password'})") {{ i18n('Login.ResetPassword.Cancel') }}
</template>
