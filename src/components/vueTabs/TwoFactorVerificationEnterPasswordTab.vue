<script setup>import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {canFocus} from '@helpers/dom/canFocus';
import {createI18nAdapter} from '@/vue/adapters';
import {createTwoFactorPasswordController, isTwoFactorPasswordNew, validateTwoFactorPassword} from '@components/vueTabs/twoFactorAuthModel';
import TwoFactorForgotPasswordLink from '@components/vueTabs/TwoFactorForgotPasswordLink.vue';
import TwoFactorPasswordInput from '@components/vueTabs/TwoFactorPasswordInput.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';
import backend from '@backend';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    managers: {type: Object, required: true},
    navigation: {type: Object, required: true},
    staticVisuals: {type: Boolean, required: false}
});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const state = ref(props.payload.state);
let latestState = props.payload.state;
const password = ref('');
const error = ref();
const submitting = ref(false);
const input = ref();
const controller = createTwoFactorPasswordController({
    tab: props.tab,
    managers: props.managers,
    navigation: props.navigation
});
const isNew = isTwoFactorPasswordNew(props.payload.state, props.payload.plainPassword);
const label = computed(() => isNew ? 'PleaseEnterFirstPassword' : 'LoginPassword');
const labelText = computed(() => !isNew && state.value.hint ? state.value.hint : undefined);
let getStateInterval;
let focusTimeout;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function clearError() {
    error.value = undefined;
}
function hasPasswordUiStateChanged(previous, next) {
    if(!previous || !next)
        return previous !== next;
    return previous.hint !== next.hint ||
        previous.has_recovery !== next.has_recovery ||
        previous.pending_reset_date !== next.pending_reset_date ||
        previous.login_email_pattern !== next.login_email_pattern ||
        !!previous.pFlags?.has_recovery !== !!next.pFlags?.has_recovery ||
        !!previous.pFlags?.has_password !== !!next.pFlags?.has_password ||
        previous.current_algo?._ !== next.current_algo?._;
}
async function refreshState() {
    try {
        const nextState = await backend.privacy.getPasswordState();
        latestState = nextState;
        if(hasPasswordUiStateChanged(state.value, nextState)) {
            state.value = nextState;
        }
    } catch{
        // The current state remains authoritative until the manager can refresh it.
    }
}
async function submit() {
    var _a, _b;
    if(submitting.value)
        return;
    clearError();
    if(!validateTwoFactorPassword(password.value)) {
        error.value = 'PleaseEnterFirstPassword';
        return;
    }
    submitting.value = true;
    try {
        if(isNew) {
            controller.openNewPassword(password.value, props.payload);
            return;
        }
        const result = await controller.checkCurrentPassword(password.value, latestState);
        if(result.status === 'rejected') {
            error.value = 'PASSWORD_HASH_INVALID';
            (_a = input.value) === null || _a === void 0 ? void 0 : _a.select();
        }
    }
    catch(_c) {
        error.value = 'PASSWORD_HASH_INVALID';
        (_b = input.value) === null || _b === void 0 ? void 0 : _b.select();
        void refreshState();
    }
    finally {
        submitting.value = false;
    }
}
onMounted(() => {
    if(!isNew) {
        void refreshState();
        getStateInterval = window.setInterval(() => {
            void refreshState();
        }, 10e3);
    }
    focusTimeout = window.setTimeout(() => {
        focusTimeout = undefined;
        var _a, _b;
        if(canFocus((_a = props.payload.isFirst) !== null && _a !== void 0 ? _a : true))
            (_b = input.value) === null || _b === void 0 ? void 0 : _b.focus();
    }, 0);
});
onBeforeUnmount(() => {
    if(getStateInterval)
        window.clearInterval(getStateInterval);
    if(focusTimeout !== undefined)
        window.clearTimeout(focusTimeout);
});
</script>

<template lang="pug">
TwoFactorSection(:tab="props.tab" variant="two-step-verification-enter-password" test-id="two-factor-enter-password")
  form(autocomplete="off" @submit.prevent="submit")
    TwoFactorPasswordInput(
      ref="input"
      v-model="password"
      name="enter-password"
      :label="label"
      :label-text="labelText"
      :error="!!error"
      test-id="two-factor-enter-password-input"
    )
    TwoFactorForgotPasswordLink(
      v-if="!isNew"
      :tab="props.tab"
      :state="state"
      :managers="props.managers"
      :navigation="props.navigation"
      :for-email="false"
      :allow-reset="true"
    )
    .input-wrapper
      .error-label(v-if="error" data-testid="two-factor-enter-password-error") {{ t(error) }}
      button.btn-primary.btn-color-primary.btn-large(type="submit" data-testid="two-factor-enter-password-continue" :disabled="submitting") {{ t(submitting ? 'PleaseWait' : 'Continue') }}
</template>
