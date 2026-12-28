<script setup vapor>
import {nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {MAX_PASSCODE_LENGTH} from '@lib/passcode/constants';
import {createI18nAdapter} from '@/vue/adapters';
import {PasscodeMismatchError} from '@components/vueTabs/passcodeLockModel';
import {getIconContent} from '@components/icon';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import commonStyles from '@components/sidebarLeft/tabs/passcodeLock/common.module.scss';

const props = defineProps({
  tab: {type: Object, required: true}
});
const i18nAdapter = createI18nAdapter();
const input = ref();
const value = ref('');
const errorKey = ref();
const submitting = ref(false);
const visible = ref(false);
let disposed = false;
let submission;
let focusTimer;

const canSubmit = () => !!value.value && value.value.length <= MAX_PASSCODE_LENGTH;
const t = (key) => i18nAdapter.t(key);

async function submit() {
  if(!canSubmit() || submitting.value) return;
  errorKey.value = undefined;
  submitting.value = true;
  submission = Promise.resolve().then(() => props.tab.payload.onSubmit(value.value, props.tab));
  props.tab.setConfirmationGuard?.(() => submission);
  try {
    await submission;
    value.value = '';
  } catch(error) {
    errorKey.value = error instanceof PasscodeMismatchError ? 'PasscodeLock.PasscodesDontMatch' : 'Error.AnError';
  } finally {
    submission = undefined;
    props.tab.setConfirmationGuard?.(undefined);
    if(!disposed) submitting.value = false;
  }
}

function clearError() {
  errorKey.value = undefined;
}

onMounted(async() => {
  await nextTick();
  if(disposed) return;
  focusTimer = window.setTimeout(() => {
    focusTimer = undefined;
    if(!disposed) input.value?.focus();
  }, 400);
});

onBeforeUnmount(() => {
  disposed = true;
  if(focusTimer !== undefined) {
    window.clearTimeout(focusTimer);
    focusTimer = undefined;
  }
  value.value = '';
  if(input.value) input.value.value = '';
  props.tab.setConfirmationGuard?.(undefined);
});
</script>

<template lang="pug">
div.passcode-enter-settings(data-testid="passcode-enter-password" :aria-busy="submitting")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          PasscodeLottie(name="UtyanPasscode")
          .passcode-space(style="height: var(--ds-space-4-5)")
          form(autocomplete="off" @submit.prevent="submit")
            .additional-padding(:class="commonStyles.AdditionalPadding")
              .input-field.input-field-password(:class="{'error': !!errorKey}")
                input.stealthy(type="password" tabindex="-1" aria-hidden="true" autocomplete="off")
                input#passcode-enter-input.input-field-input(
                  ref="input"
                  v-model="value"
                  :type="visible ? 'text' : 'password'"
                  name="notsearch_password"
                  autocomplete="off"
                  required
                  :maxlength="MAX_PASSCODE_LENGTH"
                  :aria-invalid="!!errorKey"
                  :aria-describedby="errorKey ? 'passcode-enter-error' : undefined"
                  data-testid="passcode-enter-input"
                  @input="clearError"
                )
                label.input-field-label(for="passcode-enter-input") {{ t(tab.payload.inputLabel) }}
                input.stealthy(type="password" tabindex="-1" aria-hidden="true" autocomplete="off")
                button.toggle-visible(
                  type="button"
                  data-testid="passcode-enter-visibility"
                  :aria-label="t(tab.payload.inputLabel)"
                  :aria-pressed="visible"
                  @click="visible = !visible"
                )
                  span.tgico {{ getIconContent(visible ? 'eye2' : 'eye1') }}
            .passcode-space(style="height: var(--ds-space-4)")
            .additional-padding(:class="commonStyles.AdditionalPadding")
              .passcode-error#passcode-enter-error(v-if="errorKey" role="alert" data-testid="passcode-enter-error") {{ t(errorKey) }}
              button.btn-primary.btn-color-primary.btn-large(type="submit" data-testid="passcode-enter-submit" :disabled="!canSubmit() || submitting") {{ t(tab.payload.buttonText) }}
          .passcode-space(style="height: var(--ds-space-4)")
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('PasscodeLock.Notice') }}
</template>
