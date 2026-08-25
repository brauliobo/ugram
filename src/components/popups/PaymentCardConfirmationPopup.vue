<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import styles from './paymentCardConfirmationPopup.module.scss';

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

const closeIcon = getIconContent('close');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="payment-card-confirmation-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    h2 {{ t('Checkout.PasswordEntry.Title') }}
  form(:class="styles.form" autocomplete="off" @submit.prevent="submit")
    p(:class="styles.description") {{ t('Checkout.PasswordEntry.Text', [card]) }}
    label(:class="styles.field")
      span(:class="styles.label") {{ hint }}
      input(ref="input" v-model="password" type="password" autocomplete="current-password" :class="styles.input" :aria-invalid="!!error")
    p(v-if="error" :class="styles.error" data-testid="payment-card-confirmation-error") {{ t(error) }}
    button.btn-primary(type="submit" :disabled="!password || submitting" data-testid="payment-card-confirmation-submit") {{ t(submitting ? 'PleaseWait' : 'Checkout.PasswordEntry.Pay') }}
</template>
