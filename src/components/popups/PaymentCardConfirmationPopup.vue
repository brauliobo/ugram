<script setup>
import passwordErrorKey from '@components/passwordErrorKey';
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TextField from '@/vue/common/inputs/TextField.vue';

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
    error.value = passwordErrorKey(err);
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
PopupLayout.payment-card-confirm-popup(gap="md" data-testid="payment-card-confirmation-popup-content")
  template(#header="")
    Stack(direction="row" align="center" gap="md")
      Button.payment-card-confirm-close(variant="subtle" size="md" icon="close" icon-size="lg" icon-only :aria-label="t('Close')" @click="props.controller.requestClose()")
      h2.payment-card-confirm-title {{ t('Checkout.PasswordEntry.Title') }}
  form.payment-card-confirm-form(autocomplete="off" @submit.prevent="submit")
    p.payment-card-confirm-description {{ t('Checkout.PasswordEntry.Text', [card]) }}
    TextField(
      ref="input"
      v-model="password"
      :label="hint"
      type="password"
      autocomplete="current-password"
      :class="{'is-invalid': !!error}"
    )
    StateBlock(v-if="error" kind="error" compact :message="t(error)" test-id="payment-card-confirmation-error")
    Button(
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
  line-height: var(--ds-leading-ratio-normal);
}
</style>

<style lang="scss">
.popup-payment-card-confirmation {
  .popup-container {
    min-height: auto;
  }

  .input-field-password {
    margin-top: var(--ds-space-2) !important;
  }
}
</style>
