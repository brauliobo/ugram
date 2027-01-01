<script setup>
import {computed, onMounted, onUnmounted, ref, watch} from 'vue';
import {paintQrCode} from '@helpers/qrCode/paintQrCode';
import {putPreloader} from '@components/putPreloader';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {hostEvents, HOST_EVENTS} from '@/host';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import AuthLanguageButton from '@/vue/auth/AuthLanguageButton.vue';
import AuthPasskeyButton from '@/vue/auth/AuthPasskeyButton.vue';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';
import backend from '@backend';
import {AuthAction, AuthMethod} from '@backend/contract/auth';

const QR_SIZE = 240;
const helpKeys = ['Login.QR.Help1', 'Login.QR.Help2', 'Login.QR.Help3'];
const props = defineProps({
  step: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const stickerHost = ref(null);
const showLanguage = getCurrentAccount() === 1;
const supportsPasskey = computed(() => props.step?.availableMethods?.includes(AuthMethod.PASSKEY));
i18nAdapter.subscribe(() => {
  ++languageVersion.value;
}, lifecycle);

let preloader;
let lastDrawnUri;
let qrCodeStyling;
let disposed = false;

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function formatHelpParts(key) {
  const raw = String(t(key) || '');
  return raw.split(/\s*›\s*/).filter(Boolean);
}

async function paintQR(uri) {
  if(!uri || !qrCodeStyling || !stickerHost.value || disposed) return;
  const style = window.getComputedStyle(document.documentElement);
  const {canvas} = await paintQrCode({
    data: uri,
    size: QR_SIZE,
    host: stickerHost.value,
    background: style.getPropertyValue('--light-filled-primary-color').trim(),
    foreground: style.getPropertyValue('--primary-text-color').trim(),
    logoColor: style.getPropertyValue('--primary-color').trim(),
    canvasClass: authStyles.qrCanvas,
    QRCodeStylingCtor: qrCodeStyling
  });
  if(disposed) return;
  if(preloader) {
    preloader.style.animation = 'hide-icon .4s forwards';
    canvas.style.display = 'none';
    canvas.style.animation = 'grow-icon .4s forwards';
    window.setTimeout(() => {
      if(!disposed) canvas.style.display = '';
    }, 150);
    window.setTimeout(() => {
      if(!disposed) canvas.style.animation = '';
    }, 500);
    preloader = undefined;
  } else {
    Array.from(stickerHost.value.children).slice(0, -1).forEach((element) => element.remove());
  }
  lastDrawnUri = uri;
}

watch(() => props.step?.uri, (uri) => {
  if(uri && uri !== lastDrawnUri) {
    void paintQR(uri);
  }
});

onMounted(async() => {
  if(stickerHost.value) {
    preloader = putPreloader(stickerHost.value, true);
  }
  try {
    const module = await import('qr-code-styling');
    qrCodeStyling = module.default;
  } catch(err) {
    console.warn('[Auth] QR renderer unavailable', err);
    return;
  }
  if(disposed) return;
  if(props.step?.uri) {
    void paintQR(props.step.uri);
  }
});

lifecycle.onDispose(hostEvents.on(HOST_EVENTS.THEME_CHANGED, () => {
  if(!disposed && lastDrawnUri) {
    void paintQR(lastDrawnUri);
  }
}));

onUnmounted(() => {
  disposed = true;
  lifecycle.dispose();
});
</script>

<template lang="pug">
div(:class="[authStyles.card, authStyles.pageSignQR]" data-testid="auth-sign-qr-card")
  div(:class="mediaStyles.container")
    div(:class="[mediaStyles.sticker, authStyles.qrContainer]" :style="{'--sticker-size': QR_SIZE + 'px'}" ref="stickerHost")
    div(:class="[mediaStyles.title, 'text-center', 'text-overflow-wrap']") {{ t('Login.QR.Title') }}
    div(:class="[mediaStyles.subtitle, mediaStyles.secondary, 'text-center']") {{ t('Login.QR.Subtitle') }}
  ol(:class="authStyles.qrDescription")
    li(:class="authStyles.qrDescriptionItem" v-for="(key, index) in helpKeys" :key="key")
      span(:class="authStyles.qrDescriptionMarker") {{ index + 1 }}
      span(:class="authStyles.qrDescriptionText")
        template(v-for="(part, partIndex) in formatHelpParts(key)" :key="partIndex")
          span(v-if="partIndex > 0" :class="authStyles.qrDescriptionSeparator" aria-hidden="true") ›
          | {{ part }}
  button.btn-primary.btn-secondary.btn-primary-transparent.primary(
    type="button"
    data-testid="auth-qr-cancel"
    @click="void backend.auth.requestAction({stepId: step.stepId, action: AuthAction.CANCEL})"
  ) {{ t('Login.QR.Cancel') }}
  AuthLanguageButton(v-if="showLanguage")
  AuthPasskeyButton(v-if="supportsPasskey" :step="step")
</template>
