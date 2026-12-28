<script setup vapor>import {onBeforeUnmount, onMounted, ref} from 'vue';
import {toastNew} from '@components/toast';
import {createI18nAdapter} from '@/vue/adapters';
import {validateTwoFactorHint} from '@components/vueTabs/twoFactorAuthModel';
import TwoFactorIllustration from '@components/vueTabs/TwoFactorIllustration.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    navigation: {type: Object, required: true},
    onToast: {type: Function, required: false},
    staticVisuals: {type: Boolean, required: false}
});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const hint = ref('');
const input = ref();
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function showToast(key) {
    (props.onToast || ((nextKey) => toastNew({langPackKey: nextKey})))(key);
}
function openEmail(saveHint) {
    const nextHint = saveHint ? hint.value : undefined;
    if(!validateTwoFactorHint(nextHint || '', props.payload.newPassword || '')) {
        showToast('PasswordAsHintError');
        return;
    }
    void props.navigation.openEmail({
        state: props.payload.state,
        plainPassword: props.payload.plainPassword,
        newPassword: props.payload.newPassword,
        hint: nextHint,
        justSetPasssword: true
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
TwoFactorSection(:tab="props.tab" variant="two-step-verification-hint" test-id="two-factor-hint")
  TwoFactorIllustration(kind="hint" :static-visuals="props.staticVisuals" test-id="two-factor-hint-illustration")
  form(autocomplete="off" @submit.prevent="openEmail(!!hint)")
    .input-wrapper
      .input-field
        input.input-field-input(
          ref="input"
          name="hint"
          type="text"
          autocomplete="off"
          data-testid="two-factor-hint-input"
          v-model="hint"
        )
        .input-field-border
        label(for="hint") {{ t('TwoStepAuth.SetupHintPlaceholder') }}
      button.btn-primary.btn-color-primary.btn-large(type="submit" data-testid="two-factor-hint-continue") {{ t('Continue') }}
      button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="two-factor-hint-skip" @click="openEmail(false)") {{ t('YourEmailSkip') }}
</template>
