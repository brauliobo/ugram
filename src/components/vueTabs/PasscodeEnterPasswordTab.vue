<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { i18n } from '@lib/langPack';
import { MAX_PASSCODE_LENGTH } from '@lib/passcode/constants';
import { createI18nAdapter } from '@/vue/adapters';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import commonStyles from '@components/sidebarLeft/tabs/passcodeLock/common.module.scss';
const props = defineProps({
    tab: { type: Object, required: true },
    passcodeActions: { type: Object, required: true }
});
const i18nAdapter = createI18nAdapter();
const inputHost = ref();
const value = ref('');
const error = ref(false);
const submitting = ref(false);
let inputField;
let disposed = false;
const canSubmit = () => !!value.value && value.value.length <= MAX_PASSCODE_LENGTH;
function submit(event) {
    return __awaiter(this, void 0, void 0, function* () {
        event.preventDefault();
        if (!canSubmit() || submitting.value)
            return;
        submitting.value = true;
        try {
            const actions = yield props.passcodeActions.ready;
            yield props.tab.payload.onSubmit(value.value, props.tab, actions);
            value.value = '';
            if (inputField)
                inputField.value = '';
        }
        catch (_a) {
            error.value = true;
        }
        finally {
            if (!disposed)
                submitting.value = false;
        }
    });
}
function clearError() {
    error.value = false;
}
onMounted(() => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    inputField = new (yield import('@components/passwordInputField')).default({
        maxLength: MAX_PASSCODE_LENGTH,
        autocomplete: 'off',
        label: props.tab.payload.inputLabel,
        plainText: true,
        allowStartingSpace: true,
        onRawInput: (nextValue) => {
            value.value = nextValue;
            clearError();
        }
    });
    (_a = inputHost.value) === null || _a === void 0 ? void 0 : _a.append(inputField.container);
    yield nextTick();
    window.setTimeout(() => inputField === null || inputField === void 0 ? void 0 : inputField.input.focus(), 400);
}));
onBeforeUnmount(() => {
    disposed = true;
    if (inputField) {
        inputField.value = '';
        inputField.container.remove();
    }
    props.passcodeActions.dispose();
});</script>

<template lang="pug">
div.passcode-enter-settings(data-testid="passcode-enter-password")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          PasscodeLottie(name="UtyanPasscode")
          .passcode-space(style="height: 1.125rem")
          form(autocomplete="off" @submit="submit")
            .additional-padding(:class="commonStyles.AdditionalPadding" ref="inputHost")
            .passcode-space(style="height: 1rem")
            .additional-padding(:class="commonStyles.AdditionalPadding")
              .passcode-error(v-if="error" data-testid="passcode-enter-error") {{ i18n('PasscodeLock.PasscodesDontMatch') }}
              button.btn-primary.btn-color-primary.btn-large(type="submit" data-testid="passcode-enter-submit" :disabled="!canSubmit() || submitting") {{ i18n(tab.payload.buttonText) }}
          .passcode-space(style="height: 1rem")
      .sidebar-left-section-caption.sidebar-left-section-content {{ i18n('PasscodeLock.Notice') }}
</template>

