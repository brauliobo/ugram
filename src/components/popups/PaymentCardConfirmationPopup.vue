<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsStack from '@/vue/common/DsStack.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const password = ref('');
const error = ref();
const submitting = ref(false);
const input = ref();
const card = computed(() => props.popupProps.card || '');
const hint = computed(() => props.popupProps.passwordState?.hint || '');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

async function submit() {
  if(!password.value || submitting.value) return;
  error.value = undefined;
  submitting.value = true;
  try {
    await props.popupProps.onSubmit(password.value);
  } catch(err) {
    error.value = err?.type || 'Error.AnError';
    input.value?.select();
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  input.value?.focus();
});

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
DsPopupLayout.payment-card-confirm-popup(gap="md" data-testid="payment-card-confirmation-popup-content")
  template(#header="")
    DsStack(direction="row" align="center" gap="md")
      button.btn-icon.payment-card-confirm-close(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
        DsIcon(name="close" size="lg")
      h2.payment-card-confirm-title {{ t('Checkout.PasswordEntry.Title') }}
  form.payment-card-confirm-form(autocomplete="off" @submit.prevent="submit")
    p.payment-card-confirm-description {{ t('Checkout.PasswordEntry.Text', [card]) }}
    label.payment-card-confirm-field
      span.payment-card-confirm-label {{ hint }}
      input.payment-card-confirm-input(
        ref="input"
        v-model="password"
        type="password"
        autocomplete="current-password"
        :aria-invalid="!!error"
      )
    p.payment-card-confirm-error(v-if="error" data-testid="payment-card-confirmation-error") {{ t(error) }}
    DsButton(
      variant="primary"
      size="lg"
      type="submit"
      full-width
      :disabled="!password || submitting"
      :loading="submitting"
      test-id="payment-card-confirmation-submit"
    ) {{ t(submitting ? 'PleaseWait' : 'Checkout.PasswordEntry.Pay') }}
</template>

<style scoped>
.payment-card-confirm-popup {
  width: min(var(--ds-size-480), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  max-height: calc(100vh - var(--ds-space-8));
  padding: var(--ds-space-5);
}

.payment-card-confirm-close {
  width: var(--ds-space-10);
  height: var(--ds-space-10);
}

.payment-card-confirm-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.payment-card-confirm-form {
  display: grid;
  gap: var(--ds-space-4);
  margin-top: var(--ds-space-2);
}

.payment-card-confirm-description {
  margin: 0;
  color: var(--secondary-text-color);
  line-height: 1.45;
}

.payment-card-confirm-field {
  display: grid;
  gap: var(--ds-space-2);
}

.payment-card-confirm-label {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
}

.payment-card-confirm-input {
  width: 100%;
  min-height: var(--ds-space-12);
  padding: var(--ds-space-3) var(--ds-space-4);
  border: var(--ds-border-width-hairline) solid var(--border-color, var(--ds-gray-35));
  border-radius: var(--ds-radius-lg);
  background: var(--secondary-bg-color);
  color: var(--text-color);
  font: inherit;
  box-sizing: border-box;
}

.payment-card-confirm-input:focus {
  border-color: var(--primary-color);
  outline: var(--ds-border-width-medium) solid color-mix(in srgb, var(--primary-color) var(--ds-pct-30), transparent);
  outline-offset: var(--ds-space-px);
}

.payment-card-confirm-error {
  margin: 0;
  color: var(--danger-color, var(--ds-color-red-soft));
}
</style>
