<script setup vapor>
import {onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  country: {type: String, required: false},
  onError: {type: Function, required: false},
  onLoadingChange: {type: Function, required: false},
  onVerify: {type: Function, required: true}
});
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const loading = ref(false);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

async function verify() {
  if(loading.value) return;
  loading.value = true;
  props.onLoadingChange?.(true);
  try {
    await props.onVerify();
  } catch(error) {
    props.onError?.(error);
  } finally {
    loading.value = false;
    props.onLoadingChange?.(false);
  }
}
i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
.age-verification-content(data-testid="age-verification-popup" :aria-busy="loading")
  p.age-verification-text {{ t(props.country === 'GB' ? 'AgeVerification.TextGB' : 'AgeVerification.Text') }}
  button.btn-primary.btn-color-primary.age-verification-button(type="button" data-testid="age-verification-action" :disabled="loading" @click="verify") {{ t('AgeVerification.Action') }}
</template>

<style lang="scss">
.age-verification-text {
  margin: 0;
  white-space: pre-wrap;
  text-align: center;
  text-wrap: balance;
  font-size: var(--type-secondary-size);
}

.age-verification-button {
  width: 100%;
  margin-top: var(--ds-space-6);
  height: var(--ds-space-10);
}
</style>
