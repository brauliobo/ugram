<script setup vapor>import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {toastNew} from '@components/toast';
import {createI18nAdapter} from '@/vue/adapters';
import {createForgotPasswordController} from '@components/vueTabs/twoFactorAuthModel';
const props = defineProps({
    tab: {type: Object, required: true},
    state: {type: Object, required: true},
    managers: {type: Object, required: true},
    navigation: {type: Object, required: true},
    forEmail: {type: Boolean, required: true},
    allowReset: {type: Boolean, required: true},
    confirmReset: {type: Function, required: false},
    onToast: {type: Function, required: false}
});
const view = ref({
    mode: 'forgot'
});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
let unsubscribe;
let controller;
const labelKey = computed(() => {
    if(view.value.mode === 'pending')
        return 'ResetPassword.RequestPending';
    if(view.value.mode === 'ready')
        return 'ResetPassword.Action';
    return view.value.mode === 'trouble' ? 'TroubleEmail' : 'ForgotPassword';
});
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function defaultToast(key, args) {
    toastNew({langPackKey: key, langPackArguments: args});
}
async function defaultConfirmReset() {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    try {
        await confirmationPopup({
            titleLangKey: 'ResetPassword.Title',
            descriptionLangKey: view.value.mode === 'ready' ? 'ResetPassword.Confirm' :
                props.forEmail ? 'ResetPassword.TroubleText' : 'ResetPassword.NoRecovery',
            button: {langKey: 'Reset'}
        });
        return true;
    }
    catch(_a) {
        return false;
    }
}
function resetText() {
    if(view.value.mode !== 'pending')
        return '';
    const seconds = Math.max(0, (view.value.pendingResetDate || 0) - Math.floor(Date.now() / 1000));
    return `${seconds}s`;
}
function pendingText() {
    return t('ResetPassword.RequestPending', [resetText()]);
}
async function handleClick() {
    await controller.reset();
}
async function handleCancel() {
    await controller.cancel();
}
onMounted(() => {
    controller = createForgotPasswordController({
        tab: props.tab,
        state: props.state,
        managers: props.managers,
        navigation: props.navigation,
        forEmail: props.forEmail,
        allowReset: props.allowReset,
        confirmReset: props.confirmReset || defaultConfirmReset,
        onToast: props.onToast || defaultToast
    });
    unsubscribe = controller.subscribe((nextState) => view.value = nextState);
});
onBeforeUnmount(() => {
    unsubscribe === null || unsubscribe === void 0 ? void 0 : unsubscribe();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
});
</script>

<template lang="pug">
div.two-factor-forgot(data-testid="two-factor-forgot")
  template(v-if="view.mode === 'pending'")
    span {{ pendingText() }}
    button.two-factor-link(type="button" data-testid="two-factor-forgot-cancel" @click="handleCancel") {{ t('Cancel') }}
  button.two-factor-link(v-else type="button" data-testid="two-factor-forgot-reset" @click="handleClick") {{ t(labelKey) }}
</template>
