<script setup>
import {computed, ref} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';
import {createI18nAdapter} from '@/vue/adapters';
import {toastNew} from '@components/toast';
import TwoFactorIllustration from '@components/vueTabs/TwoFactorIllustration.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';
import backend from '@backend';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    navigation: {type: Object, required: true},
    confirmDisable: {type: Function, required: false},
    onToast: {type: Function, required: false},
    staticVisuals: {type: Boolean, required: false}
});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const hasPassword = computed(() => backend.model.auth.hasPassword(props.payload.state));
const hasRecovery = computed(() => backend.model.auth.hasRecovery(props.payload.state));
const caption = computed(() => hasPassword.value ? 'TwoStepAuth.GenericHelp' : 'TwoStepAuth.SetPasswordHelp');
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
async function defaultConfirmDisable() {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    try {
        await confirmationPopup({
            titleLangKey: 'TurnPasswordOffQuestionTitle',
            descriptionLangKey: 'TurnPasswordOffQuestion',
            button: {langKey: 'Disable', isDanger: true}
        });
        return true;
    }
    catch(_a) {
        return false;
    }
}
async function disablePassword() {
    const confirmed = await (props.confirmDisable || defaultConfirmDisable)();
    if(!confirmed)
        return;
    try {
        await backend.privacy.updateTwoFactorSettings({currentPassword: props.payload.plainPassword});
        await props.navigation.sliceToSettings(props.tab);
        props.tab.close();
    }
    catch(_a) {
        (props.onToast || ((key) => toastNew({langPackKey: key})))('Error.AnError');
    }
}
function openSetPassword() {
    void props.navigation.openEnterPassword({state: props.payload.state});
}
function openChangePassword() {
    void props.navigation.openEnterPassword({
        state: props.payload.state,
        plainPassword: props.payload.plainPassword
    });
}
function openEmail() {
    void props.navigation.openEmail({
        state: props.payload.state,
        hint: props.payload.state.hint,
        plainPassword: props.payload.plainPassword,
        newPassword: props.payload.plainPassword,
        isFirst: true
    });
}
</script>

<template lang="pug">
TwoFactorSection(:tab="props.tab" variant="two-step-verification-main" :caption="caption" test-id="two-factor-main")
  TwoFactorIllustration(kind="lock" :static-visuals="props.staticVisuals" test-id="two-factor-main-illustration")
  .input-wrapper(v-if="!hasPassword")
    button.btn-primary.btn-color-primary.btn-large(type="button" data-testid="two-factor-main-set" @click="openSetPassword") {{ t('TwoStepVerificationSetPassword') }}
  template(v-else)
    button.btn-primary.btn-transparent(type="button" data-testid="two-factor-main-change" @click="openChangePassword")
      Icon.button-icon(name="edit" size="lg")
      | {{ t('TwoStepAuth.ChangePassword') }}
    button.btn-primary.btn-transparent(type="button" data-testid="two-factor-main-disable" @click="disablePassword")
      Icon.button-icon(name="passwordoff" size="lg")
      | {{ t('TwoStepAuth.RemovePassword') }}
    button.btn-primary.btn-transparent(type="button" data-testid="two-factor-main-email" @click="openEmail")
      Icon.button-icon(name="email" size="lg")
      | {{ hasPassword && hasRecovery ? t('TwoStepAuth.ChangeEmail') : t('TwoStepAuth.SetupEmail') }}
</template>
