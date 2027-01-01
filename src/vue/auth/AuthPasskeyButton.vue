<script setup>
import {onMounted, onUnmounted, ref, watch} from 'vue';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import {changeAccount} from '@lib/accounts/changeAccount';
import {toastNew} from '@components/toast';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import backend from '@backend';
import {AuthAction, AuthErrorKind} from '@backend/contract/auth';

const props = defineProps({
  step: {type: Object, required: true},
  disabled: {type: Boolean, required: false}
});

const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const visible = ref(false);
const submitting = ref(false);
const languageVersion = ref(0);
let passkeyOptionJSON = '';
let disposed = false;

i18nAdapter.subscribe(() => {
  ++languageVersion.value;
}, i18nLifecycle);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function applyOptions(json) {
  if(!json) return;
  passkeyOptionJSON = json;
  visible.value = true;
}

async function loadPasskey(refresh = false) {
  if(!IS_WEB_AUTHN_SUPPORTED || disposed) return;
  try {
    const next = await backend.auth.requestAction({
      stepId: props.step.stepId,
      action: AuthAction.PREPARE_PASSKEY,
      ...(refresh && {payload: {refresh: true}})
    });
    if(disposed) return;
    applyOptions(next?.passkeyOptionsJson || props.step?.passkeyOptionsJson);
  } catch(err) {
    if(!disposed) console.warn('[Auth] passkey login unavailable', err);
  }
}

async function loginWithPasskey() {
  if(!passkeyOptionJSON || submitting.value || props.disabled) return;
  submitting.value = true;
  const {stepId} = props.step;
  try {
    const credential = await navigator.credentials.get({
      publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(JSON.parse(passkeyOptionJSON).publicKey)
    });
    if(!credential) throw new Error('Passkey credential was not returned');
    const next = await backend.auth.submit({
      stepId,
      payload: {passkeyCredential: credential}
    });
    if(disposed) return;
    if(next?.passkeyError) {
      if(next.passkeyError.kind === AuthErrorKind.ACCOUNT_ALREADY_LOGGED_IN) {
        changeAccount(next.passkeyError.accountNumber);
        return;
      }
      toastNew({
        langPackKey: next.passkeyError.kind === AuthErrorKind.PASSKEY_NOT_FOUND ?
          'Login.Passkey.Error.NotFound' :
          'Login.Passkey.Error'
      });
      await loadPasskey(true);
    }
  } catch(err) {
    if(disposed) return;
    toastNew({langPackKey: 'Login.Passkey.Error'});
    await loadPasskey(true);
  } finally {
    if(!disposed) submitting.value = false;
  }
}

watch(() => props.step?.passkeyOptionsJson, (json) => {
  applyOptions(json);
});

onMounted(() => {
  applyOptions(props.step?.passkeyOptionsJson);
  void loadPasskey();
});

onUnmounted(() => {
  disposed = true;
  i18nLifecycle.dispose();
});
</script>

<template lang="pug">
button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="auth-passkey-button" :disabled="disabled || submitting" v-if="visible" @click="loginWithPasskey")
  span {{ t('Login.Passkey') }}
  svg.preloader-circular(v-if="submitting" xmlns="http://www.w3.org/2000/svg" viewBox="25 25 50 50")
    circle.preloader-path(cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10")
</template>
