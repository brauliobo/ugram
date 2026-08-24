<script setup lang="ts">
import {onMounted, onUnmounted, ref} from 'vue';

import type {AuthPasskeyLoginOptions, InputPasskeyResponse} from '@layer';
import type {TrueDcId} from '@types';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import AccountController from '@lib/accounts/accountController';
import {changeAccount} from '@lib/accounts/changeAccount';
import type {ActiveAccountNumber} from '@lib/accounts/types';
import {getInputPasskeyCredential} from '@appManagers/utils/account/getInputPasskeyResponse';
import {toastNew} from '@components/toast';
import type {LangPackKey} from '@lib/langPack';
import {createManagerAccess} from '@/vue/adapters/managers';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createI18nAdapter} from '@/vue/adapters/i18n';
import type {CardSpec} from '@/pages/authFlow';

const props = defineProps<{
  disabled?: boolean
}>();

const emit = defineEmits<{
  navigate: [spec: CardSpec],
  'to-im': []
}>();

let passkeyOptionsPromise: Promise<[TrueDcId, AuthPasskeyLoginOptions]> | undefined;

const accountManager = createManagerAccess().get('appAccountManager');
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const visible = ref(false);
const submitting = ref(false);
const languageVersion = ref(0);
let passkeyOptionJSON: string | undefined;
let passkeyInitDcId: TrueDcId | undefined;
let disposed = false;

i18nAdapter.subscribe(() => {
  ++languageVersion.value;
}, i18nLifecycle);

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

async function loadPasskey(overwrite = false) {
  if(!IS_WEB_AUTHN_SUPPORTED || disposed) return;
  if(overwrite) passkeyOptionsPromise = undefined;

  try {
    passkeyOptionsPromise ||= accountManager.getPasskeyLoginOptions();
    const [dcId, options] = await passkeyOptionsPromise;
    if(disposed) return;

    passkeyInitDcId = dcId || undefined;
    passkeyOptionJSON = options.options.data;
    visible.value = true;
  } catch(err) {
    if(!disposed) console.warn('[Auth] passkey login unavailable', err);
  }
}

async function loginWithPasskey() {
  if(!passkeyOptionJSON || submitting.value || props.disabled) return;

  submitting.value = true;
  try {
    const userIds = await AccountController.getUserIds();
    const credential = await navigator.credentials.get({
      publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(JSON.parse(passkeyOptionJSON).publicKey)
    });
    if(!credential) throw new Error('Passkey credential was not returned');

    const inputPasskeyCredential = getInputPasskeyCredential(credential as PublicKeyCredential);
    const [dcId, userId] = (inputPasskeyCredential.response as InputPasskeyResponse.inputPasskeyResponseLogin)
    .user_handle.split(':').map((value) => parseInt(value));
    const existingIndex = userIds.indexOf(userId);

    if(existingIndex !== -1) {
      changeAccount(existingIndex + 1 as ActiveAccountNumber);
      return;
    }

    await accountManager.setPasskeyLoginBaseDcId(dcId as TrueDcId);
    await accountManager.finishPasskeyLogin(
      inputPasskeyCredential,
      passkeyInitDcId === dcId ? undefined : passkeyInitDcId
    );
    emit('to-im');
  } catch(err) {
    if((err as ApiError).type === 'SESSION_PASSWORD_NEEDED') {
      emit('navigate', {name: 'password'});
      return;
    }

    toastNew({langPackKey: (err as ApiError).type === 'PASSKEY_CREDENTIAL_NOT_FOUND' ?
      'Login.Passkey.Error.NotFound' : 'Login.Passkey.Error'});
    await loadPasskey(true);
  } finally {
    if(!disposed) submitting.value = false;
  }
}

onMounted(() => {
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
