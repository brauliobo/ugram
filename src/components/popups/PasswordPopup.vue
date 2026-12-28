<script setup vapor>
import {onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  hint: {type: String, default: ''},
  onInput: {type: Function, required: true},
  onRecovery: {type: Function, required: false},
  recoveryAvailable: {type: Boolean, default: false}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const visible = ref(false);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
.password-popup-content
  label.password-popup-field
    span.password-popup-label {{ hint || t('PleaseEnterCurrentPassword') }}
    .password-popup-input-wrap
      input.password-popup-input(
        autofocus
        :type="visible ? 'text' : 'password'"
        autocomplete="current-password"
        data-testid="password-popup-input"
        @input="onInput($event.target.value)"
      )
      button.password-popup-toggle.btn-icon(
        type="button"
        :aria-label="t(visible ? 'Hide' : 'Show')"
        :aria-pressed="visible"
        @click="visible = !visible"
      ) {{ visible ? '×' : '•' }}
  button.password-popup-recovery.btn-transparent.primary(
    v-if="recoveryAvailable && onRecovery"
    type="button"
    @click="onRecovery"
  ) {{ t('ForgotPassword') }}
</template>

<style lang="scss">
.password-popup-content {
  padding-top: var(--ds-space-2);
}

.password-popup-field,
.password-popup-input-wrap {
  display: grid;
}

.password-popup-label {
  margin-bottom: var(--ds-space-1-5);
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size);
}

.password-popup-input-wrap {
  grid-template-columns: minmax(0, 1fr) var(--ds-space-11);
  border: var(--ds-border-input);
  border-radius: var(--ds-radius-lg);
}

.password-popup-input {
  min-width: 0;
  height: var(--ds-space-12);
  padding: 0 var(--ds-space-3-5);
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--primary-text-color);
}

.password-popup-toggle {
  width: var(--ds-space-11);
  height: var(--ds-space-12);
}

.password-popup-recovery {
  margin-top: var(--ds-space-3);
}
</style>
