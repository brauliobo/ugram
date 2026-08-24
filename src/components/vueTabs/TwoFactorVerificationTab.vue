<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, ref } from 'vue';
import { createI18nAdapter } from '@/vue/adapters';
import { toastNew } from '@components/toast';
import TwoFactorIllustration from '@components/vueTabs/TwoFactorIllustration.vue';
import TwoFactorSection from '@components/vueTabs/TwoFactorSection.vue';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: true },
    navigation: { type: Object, required: true },
    confirmDisable: { type: Function, required: false },
    onToast: { type: Function, required: false },
    staticVisuals: { type: Boolean, required: false }
});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const hasPassword = computed(() => props.payload.state.pFlags.has_password);
const caption = computed(() => hasPassword.value ? 'TwoStepAuth.GenericHelp' : 'TwoStepAuth.SetPasswordHelp');
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function defaultConfirmDisable() {
    return __awaiter(this, void 0, void 0, function* () {
        const { default: confirmationPopup } = yield import('@components/confirmationPopup');
        try {
            yield confirmationPopup({
                titleLangKey: 'TurnPasswordOffQuestionTitle',
                descriptionLangKey: 'TurnPasswordOffQuestion',
                button: { langKey: 'Disable', isDanger: true }
            });
            return true;
        }
        catch (_a) {
            return false;
        }
    });
}
function disablePassword() {
    return __awaiter(this, void 0, void 0, function* () {
        const confirmed = yield (props.confirmDisable || defaultConfirmDisable)();
        if (!confirmed)
            return;
        try {
            yield props.managers.passwordManager.updateSettings({ currentPassword: props.payload.plainPassword });
            yield props.navigation.sliceToSettings(props.tab);
            props.tab.close();
        }
        catch (_a) {
            (props.onToast || ((key) => toastNew({ langPackKey: key })))('Error.AnError');
        }
    });
}
function openSetPassword() {
    void props.navigation.openEnterPassword({ state: props.payload.state });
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
}</script>

<template lang="pug">
TwoFactorSection(:tab="props.tab" variant="two-step-verification-main" :caption="caption" test-id="two-factor-main")
  TwoFactorIllustration(kind="lock" :static-visuals="props.staticVisuals" test-id="two-factor-main-illustration")
  .input-wrapper(v-if="!hasPassword")
    button.btn-primary.btn-color-primary.btn-large(type="button" data-testid="two-factor-main-set" @click="openSetPassword") {{ t('TwoStepVerificationSetPassword') }}
  template(v-else)
    button.btn-primary.btn-transparent(type="button" data-testid="two-factor-main-change" @click="openChangePassword")
      span.button-icon.tgico.edit
      | {{ t('TwoStepAuth.ChangePassword') }}
    button.btn-primary.btn-transparent(type="button" data-testid="two-factor-main-disable" @click="disablePassword")
      span.button-icon.tgico.passwordoff
      | {{ t('TwoStepAuth.RemovePassword') }}
    button.btn-primary.btn-transparent(type="button" data-testid="two-factor-main-email" @click="openEmail")
      span.button-icon.tgico.email
      | {{ hasPassword && props.payload.state.pFlags.has_recovery ? t('TwoStepAuth.ChangeEmail') : t('TwoStepAuth.SetupEmail') }}
</template>
