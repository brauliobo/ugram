<script setup vapor>
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {wrapEmailPattern} from '@components/vueTabs/emailPattern';
import I18n, {i18n} from '@lib/langPack';
import focusWhenConnected from '@helpers/dom/focusWhenConnected';
import mediaSizes from '@helpers/mediaSizes';
import replaceContent from '@helpers/dom/replaceContent';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createManagerAccess} from '@/vue/adapters/managers';
import AuthCodeInput from '@/vue/auth/AuthCodeInput.vue';
import AuthIllustration from '@/vue/auth/AuthIllustration.vue';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';

const props = defineProps({spec: {type: Object, required: true}});
const emit = defineEmits(['navigate', 'to-im']);
const passwordManager = createManagerAccess().get('passwordManager');
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const codeInput = ref();
const subtitle = ref();
const errorText = ref('');
const submitting = ref(false);
const stickerSize = mediaSizes.isMobile ? 100 : 130;
let cancelFocus;
let disposed = false;

i18nAdapter.subscribe(() => ++languageVersion.value, i18nLifecycle);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function renderSubtitle() {
  if(subtitle.value) {
    replaceContent(subtitle.value, i18n('Login.ResetPassword.Subtitle', [
      wrapEmailPattern(props.spec.payload.email_pattern)
    ]));
  }
}

async function submitCode(code) {
  if(disposed || submitting.value) return;
  submitting.value = true;
  try {
    await passwordManager.confirmPasswordResetEmail(code);
    if(!disposed) emit('to-im');
  } catch(error) {
    if(disposed) return;
    codeInput.value?.clear();
    errorText.value = error.type === 'CODE_INVALID' ?
      I18n.format('PHONE_CODE_INVALID', true) : I18n.format('Error.AnError', true);
    await nextTick();
    codeInput.value?.focus();
  } finally {
    if(!disposed) submitting.value = false;
  }
}

watch(languageVersion, renderSubtitle);
watch(() => props.spec.payload.email_pattern, renderSubtitle);

onMounted(async() => {
  renderSubtitle();
  await nextTick();
  const input = codeInput.value?.input;
  if(input) cancelFocus = focusWhenConnected(input, () => !disposed);
});

onBeforeUnmount(() => {
  disposed = true;
  i18nLifecycle.dispose();
  cancelFocus?.();
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageEmailRecover]" data-testid="auth-email-recover-card" :aria-busy="submitting")
  div(:class="mediaStyles.container")
    div(:class="mediaStyles.sticker" :style="{'--sticker-size': stickerSize + 'px'}")
      AuthIllustration(kind="mailbox" :size="stickerSize")
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']") {{ t('Login.ResetPassword.Title') }}
    div(:class="[mediaStyles.subtitle, 'text-center']" ref="subtitle")
  div.input-wrapper
    AuthCodeInput(
      ref="codeInput"
      :length="6"
      :disabled="submitting"
      :error="!!errorText"
      :label="t('Code')"
      test-id="auth-email-recover-code-input"
      @change="errorText = ''"
      @fill="submitCode"
    )
    div(:class="authStyles.errorLabel" data-testid="auth-email-recover-error" role="alert") {{ errorText }}
    button.btn-primary.btn-secondary.btn-primary-transparent.primary(
      type="button"
      data-testid="auth-email-recover-cancel"
      :disabled="submitting"
      @click="emit('navigate', {name: 'password'})"
    ) {{ t('Login.ResetPassword.Cancel') }}
</template>
