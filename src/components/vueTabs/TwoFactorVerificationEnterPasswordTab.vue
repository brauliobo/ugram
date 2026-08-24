<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { canFocus } from '@helpers/dom/canFocus';
import { createI18nAdapter } from '@/vue/adapters';
import { createTwoFactorPasswordController, isTwoFactorPasswordNew, validateTwoFactorPassword } from '@components/vueTabs/twoFactorAuthModel';
import TwoFactorForgotPasswordLink from '@components/vueTabs/TwoFactorForgotPasswordLink.vue';
import TwoFactorPasswordInput from '@components/vueTabs/TwoFactorPasswordInput.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: true },
    navigation: { type: Object, required: true },
    staticVisuals: { type: Boolean, required: false }
});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const state = ref(props.payload.state);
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
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function clearError() {
    error.value = undefined;
}
function refreshState() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            state.value = yield props.managers.passwordManager.getState();
        }
        catch (_a) {
            // The current state remains authoritative until the manager can refresh it.
        }
    });
}
function submit() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        if (submitting.value)
            return;
        clearError();
        if (!validateTwoFactorPassword(password.value)) {
            error.value = 'PleaseEnterFirstPassword';
            return;
        }
        submitting.value = true;
        try {
            if (isNew) {
                controller.openNewPassword(password.value, props.payload);
                return;
            }
            const result = yield controller.checkCurrentPassword(password.value, state.value);
            if (result.status === 'rejected') {
                error.value = 'PASSWORD_HASH_INVALID';
                (_a = input.value) === null || _a === void 0 ? void 0 : _a.select();
            }
        }
        catch (_c) {
            error.value = 'PASSWORD_HASH_INVALID';
            (_b = input.value) === null || _b === void 0 ? void 0 : _b.select();
            void refreshState();
        }
        finally {
            submitting.value = false;
        }
    });
}
onMounted(() => {
    if (!isNew) {
        void refreshState();
        getStateInterval = window.setInterval(() => {
            void refreshState();
        }, 10e3);
    }
    window.setTimeout(() => {
        var _a, _b;
        if (canFocus((_a = props.payload.isFirst) !== null && _a !== void 0 ? _a : true))
            (_b = input.value) === null || _b === void 0 ? void 0 : _b.focus();
    }, 0);
});
onBeforeUnmount(() => {
    if (getStateInterval)
        window.clearInterval(getStateInterval);
});</script>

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
