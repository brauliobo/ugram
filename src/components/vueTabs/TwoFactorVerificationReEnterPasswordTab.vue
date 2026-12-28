<script setup vapor>import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {validateTwoFactorPasswordConfirmation} from '@components/vueTabs/twoFactorAuthModel';
import TwoFactorPasswordInput from '@components/vueTabs/TwoFactorPasswordInput.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    navigation: {type: Object, required: true},
    staticVisuals: {type: Boolean, required: false}
});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const password = ref('');
const error = ref(false);
const input = ref();
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function submit() {
    error.value = !validateTwoFactorPasswordConfirmation(props.payload.newPassword || '', password.value);
    if(error.value)
        return;
    void props.navigation.openHint({
        state: props.payload.state,
        plainPassword: props.payload.plainPassword,
        newPassword: props.payload.newPassword
    });
}
let focusTimeout;
onMounted(() => {
    focusTimeout = window.setTimeout(() => {
        focusTimeout = undefined;
        var _a;
        return (_a = input.value) === null || _a === void 0 ? void 0 : _a.focus();
    }, 0);
});
onBeforeUnmount(() => {
    if(focusTimeout !== undefined)
        window.clearTimeout(focusTimeout);
});
</script>

<template lang="pug">
TwoFactorSection(:tab="props.tab" variant="two-step-verification-enter-password two-step-verification-re-enter-password" test-id="two-factor-re-enter-password")
  form(autocomplete="off" @submit.prevent="submit")
    TwoFactorPasswordInput(
      ref="input"
      v-model="password"
      name="re-enter-password"
      label="PleaseReEnterPassword"
      :error="error"
      test-id="two-factor-re-enter-password-input"
    )
    .input-wrapper
      .error-label(v-if="error" data-testid="two-factor-re-enter-password-error") {{ t('PleaseReEnterPassword') }}
      button.btn-primary.btn-color-primary.btn-large(type="submit" data-testid="two-factor-re-enter-password-continue") {{ t('Continue') }}
</template>
