<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onMounted, onUnmounted, ref } from 'vue';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import AccountController from '@lib/accounts/accountController';
import { changeAccount } from '@lib/accounts/changeAccount';
import { getInputPasskeyCredential } from '@appManagers/utils/account/getInputPasskeyResponse';
import { toastNew } from '@components/toast';
import { createManagerAccess } from '@/vue/adapters/managers';
import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { createI18nAdapter } from '@/vue/adapters/i18n';
const props = defineProps({
    disabled: { type: Boolean, required: false }
});
const emit = defineEmits(["navigate", "to-im"]);
let passkeyOptionsPromise;
const accountManager = createManagerAccess().get('appAccountManager');
const i18nAdapter = createI18nAdapter();
const i18nLifecycle = createAdapterLifecycle();
const visible = ref(false);
const submitting = ref(false);
const languageVersion = ref(0);
let passkeyOptionJSON;
let passkeyInitDcId;
let disposed = false;
i18nAdapter.subscribe(() => {
    ++languageVersion.value;
}, i18nLifecycle);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function loadPasskey() {
    return __awaiter(this, arguments, void 0, function* (overwrite = false) {
        if (!IS_WEB_AUTHN_SUPPORTED || disposed)
            return;
        if (overwrite)
            passkeyOptionsPromise = undefined;
        try {
            passkeyOptionsPromise || (passkeyOptionsPromise = accountManager.getPasskeyLoginOptions());
            const [dcId, options] = yield passkeyOptionsPromise;
            if (disposed)
                return;
            passkeyInitDcId = dcId || undefined;
            passkeyOptionJSON = options.options.data;
            visible.value = true;
        }
        catch (err) {
            if (!disposed)
                console.warn('[Auth] passkey login unavailable', err);
        }
    });
}
function loginWithPasskey() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!passkeyOptionJSON || submitting.value || props.disabled)
            return;
        submitting.value = true;
        try {
            const userIds = yield AccountController.getUserIds();
            const credential = yield navigator.credentials.get({
                publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(JSON.parse(passkeyOptionJSON).publicKey)
            });
            if (!credential)
                throw new Error('Passkey credential was not returned');
            const inputPasskeyCredential = getInputPasskeyCredential(credential);
            const [dcId, userId] = inputPasskeyCredential.response
                .user_handle.split(':').map((value) => parseInt(value));
            const existingIndex = userIds.indexOf(userId);
            if (existingIndex !== -1) {
                changeAccount(existingIndex + 1);
                return;
            }
            yield accountManager.setPasskeyLoginBaseDcId(dcId);
            yield accountManager.finishPasskeyLogin(inputPasskeyCredential, passkeyInitDcId === dcId ? undefined : passkeyInitDcId);
            emit('to-im');
        }
        catch (err) {
            if (err.type === 'SESSION_PASSWORD_NEEDED') {
                emit('navigate', { name: 'password' });
                return;
            }
            toastNew({ langPackKey: err.type === 'PASSKEY_CREDENTIAL_NOT_FOUND' ?
                    'Login.Passkey.Error.NotFound' : 'Login.Passkey.Error' });
            yield loadPasskey(true);
        }
        finally {
            if (!disposed)
                submitting.value = false;
        }
    });
}
onMounted(() => {
    void loadPasskey();
});
onUnmounted(() => {
    disposed = true;
    i18nLifecycle.dispose();
});</script>

<template lang="pug">
button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="auth-passkey-button" :disabled="disabled || submitting" v-if="visible" @click="loginWithPasskey")
  span {{ t('Login.Passkey') }}
  svg.preloader-circular(v-if="submitting" xmlns="http://www.w3.org/2000/svg" viewBox="25 25 50 50")
    circle.preloader-path(cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10")
</template>
