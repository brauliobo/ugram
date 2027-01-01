<script setup>
import passwordErrorKey from '@components/passwordErrorKey';
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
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
    navigation: {type: Object, required: true}
});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const state = ref(props.payload.state);
let latestState = props.payload.state;
let refreshing;
const password = ref('');
const error = ref();
const submitting = ref(false);
const input = ref();
const controller = createTwoFactorPasswordController({
    tab: props.tab,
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
    const prevDetails = backend.model.auth.passwordDetails(previous);
    const nextDetails = backend.model.auth.passwordDetails(next);
    return previous.hint !== next.hint ||
        prevDetails?.pendingResetAt !== nextDetails?.pendingResetAt ||
        prevDetails?.loginEmailPattern !== nextDetails?.loginEmailPattern ||
        backend.model.auth.hasRecovery(previous) !== backend.model.auth.hasRecovery(next) ||
        backend.model.auth.hasPassword(previous) !== backend.model.auth.hasPassword(next) ||
        !backend.model.auth.samePasswordAlgo(previous, next);
}
function refreshState() {
    refreshing ??= loadState().finally(() => refreshing = undefined);
    return refreshing;
}
async function loadState() {
    try {
        const nextState = await backend.privacy.getTwoFactorState();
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
        await refreshing;
        const result = await controller.checkCurrentPassword(password.value, latestState);
        if(result.status === 'rejected') {
            error.value = 'Login.InvalidPassword';
            (_a = input.value) === null || _a === void 0 ? void 0 : _a.select();
        }
    }
    catch(reason) {
        error.value = passwordErrorKey(reason);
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
            if(!submitting.value) void refreshState();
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
      :navigation="props.navigation"
      :for-email="false"
      :allow-reset="true"
    )
    .input-wrapper
      .error-label(v-if="error" data-testid="two-factor-enter-password-error") {{ t(error) }}
      button.btn-primary.btn-color-primary.btn-large(type="submit" data-testid="two-factor-enter-password-continue" :disabled="submitting") {{ t(submitting ? 'PleaseWait' : 'Continue') }}
</template>
