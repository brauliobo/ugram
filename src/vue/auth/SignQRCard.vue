<script setup vapor>
import {onMounted, onUnmounted, ref} from 'vue';
import AccountController from '@lib/accounts/accountController';
import bytesCmp from '@helpers/bytes/bytesCmp';
import bytesToBase64 from '@helpers/bytes/bytesToBase64';
import fixBase64String from '@helpers/fixBase64String';
import pause from '@helpers/schedulers/pause';
import {paintQrCode} from '@helpers/qrCode/paintQrCode';
import {putPreloader} from '@components/putPreloader';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createManagerAccess} from '@/vue/adapters/managers';
import {subscribeToRootScopeEvent} from '@/vue/adapters/rootScope';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import AuthLanguageButton from '@/vue/auth/AuthLanguageButton.vue';
import AuthPasskeyButton from '@/vue/auth/AuthPasskeyButton.vue';
import authStyles from '@/pages/authFlow.module.scss';
import mediaStyles from '@components/mediaHeader.module.scss';
const QR_SIZE = 240;
const FETCH_INTERVAL = 3;
const helpKeys = ['Login.QR.Help1', 'Login.QR.Help2', 'Login.QR.Help3'];
defineProps({
    spec: {type: Object, required: true}
});
const emit = defineEmits(['navigate', 'to-im']);
const managerAccess = createManagerAccess();
const accountManager = managerAccess.get('appAccountManager');
const appStateManager = managerAccess.get('appStateManager');
const timeManager = managerAccess.get('timeManager');
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const stickerHost = ref(null);
const stopped = ref(false);
const showLanguage = getCurrentAccount() === 1;
i18nAdapter.subscribe(() => {
    ++languageVersion.value;
}, lifecycle);
let preloader;
let lastDrawnToken;
let previousToken;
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
function stop() {
    stopped.value = true;
}
async function paintQR(token) {
  if(!qrCodeStyling || !stickerHost.value || disposed) return;
  const style = window.getComputedStyle(document.documentElement);
  const {canvas} = await paintQrCode({
    data: 'tg://login?token=' + fixBase64String(bytesToBase64(token), true),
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
  lastDrawnToken = token;
}
async function iterate(isLoop) {
  try {
    const userIds = await AccountController.getUserIds();
    let loginToken = await accountManager.exportLoginToken(userIds.map((userId) => userId.toUserId()));
    if(loginToken._ === 'auth.loginTokenMigrateTo') {
      loginToken = await accountManager.importLoginToken(loginToken.token, loginToken.dc_id);
    }
    if(loginToken._ === 'auth.loginTokenSuccess') {
      if(loginToken.authorization._ === 'auth.authorization') {
        stop();
        emit('to-im');
      }
      return true;
    }
    if(loginToken._ !== 'auth.loginToken') return true;
    if(!previousToken || !bytesCmp(previousToken, loginToken.token)) {
      previousToken = loginToken.token;
      await paintQR(loginToken.token);
    }
    if(isLoop) {
      const timestamp = Date.now() / 1000;
      const diff = loginToken.expires - timestamp - await timeManager.getServerTimeOffset();
      await pause(diff > FETCH_INTERVAL ? FETCH_INTERVAL * 1000 : Math.max(0, diff * 1000) | 0);
    }
  } catch(err) {
    const type = String(err.type);
    if(type === 'SESSION_PASSWORD_NEEDED') {
      stop();
      emit('navigate', {name: 'password'});
      return true;
    }
    if(type === 'AUTH_TOKEN_EXPIRED') return false;
    stop();
    console.warn('[Auth] QR login unavailable', err);
    return true;
  }
  return false;
}
onMounted(async() => {
    void appStateManager.pushToState('authState', {_: 'authStateSignQr'});
    if(stickerHost.value)
        preloader = putPreloader(stickerHost.value, true);
    try {
        const module = await import('qr-code-styling');
        qrCodeStyling = module.default;
    }
    catch(err) {
        console.warn('[Auth] QR renderer unavailable', err);
        stop();
        return;
    }
    if(disposed)
        return;
    while(!stopped.value) {
      if(await iterate(true)) break;
    }
});
subscribeToRootScopeEvent('user_auth', stop, lifecycle);
subscribeToRootScopeEvent('theme_changed', () => {
    if(!stopped.value && lastDrawnToken)
        void paintQR(lastDrawnToken);
}, lifecycle);
onUnmounted(() => {
    disposed = true;
    stop();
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
  button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="auth-qr-cancel" @click="stop(); emit('navigate', {name: 'signIn'})") {{ t('Login.QR.Cancel') }}
  AuthLanguageButton(v-if="showLanguage")
  AuthPasskeyButton(@navigate="emit('navigate', $event)" @to-im="emit('to-im')")
</template>
