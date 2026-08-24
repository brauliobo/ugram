<script setup lang="ts">
import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import type PasswordInputField from '@components/passwordInputField';
import {i18n} from '@lib/langPack';
import {MAX_PASSCODE_LENGTH} from '@lib/passcode/constants';
import {createI18nAdapter} from '@/vue/adapters';
import type {PasscodeActionsBridge, PasscodeEnterPasswordPayload} from '@components/vueTabs/passcodeLockModel';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import commonStyles from '@components/sidebarLeft/tabs/passcodeLock/common.module.scss';

const props = defineProps<{
  tab: {payload: PasscodeEnterPasswordPayload},
  passcodeActions: PasscodeActionsBridge
}>();
const i18nAdapter = createI18nAdapter();
const inputHost = ref<HTMLDivElement>();
const value = ref('');
const error = ref(false);
const submitting = ref(false);
let inputField: PasswordInputField | undefined;
let disposed = false;

const canSubmit = () => !!value.value && value.value.length <= MAX_PASSCODE_LENGTH;

async function submit(event: Event) {
  event.preventDefault();
  if(!canSubmit() || submitting.value) return;
  submitting.value = true;
  try {
    const actions = await props.passcodeActions.ready;
    await props.tab.payload.onSubmit(value.value, props.tab, actions);
    value.value = '';
    if(inputField) inputField.value = '';
  } catch{
    error.value = true;
  } finally {
    if(!disposed) submitting.value = false;
  }
}

function clearError() {
  error.value = false;
}

onMounted(async() => {
  inputField = new (await import('@components/passwordInputField')).default({
    maxLength: MAX_PASSCODE_LENGTH,
    autocomplete: 'off',
    label: props.tab.payload.inputLabel,
    plainText: true,
    allowStartingSpace: true,
    onRawInput: (nextValue) => {
      value.value = nextValue;
      clearError();
    }
  }) as PasswordInputField;
  inputHost.value?.append(inputField.container);
  await nextTick();
  window.setTimeout(() => inputField?.input.focus(), 400);
});

onBeforeUnmount(() => {
  disposed = true;
  if(inputField) {
    inputField.value = '';
    inputField.container.remove();
  }
  props.passcodeActions.dispose();
});
</script>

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

