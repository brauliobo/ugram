<script setup>
import {onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import DsStack from '@/vue/common/DsStack.vue';
import DsTextField from '@/vue/common/DsTextField.vue';

const props = defineProps({
  hint: {type: String, default: ''},
  onInput: {type: Function, required: true},
  onRecovery: {type: Function, required: false},
  recoveryAvailable: {type: Boolean, default: false}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const password = ref('');
const visible = ref(false);

function handleInput(value) {
  password.value = value;
  props.onInput(value);
}

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
DsStack.password-popup-content(gap="md")
  DsTextField(
    :model-value="password"
    :label="hint || t('PleaseEnterCurrentPassword')"
    autofocus
    :type="visible ? 'text' : 'password'"
    autocomplete="current-password"
    input-test-id="password-popup-input"
    @input="handleInput"
  )
    template(#trailing="")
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

<style scoped lang="scss">
.password-popup-content {
  padding-top: var(--ds-space-2);
}

.password-popup-toggle {
  width: var(--ds-space-8);
  height: var(--ds-space-8);
}

.password-popup-recovery {
  align-self: flex-start;
}
</style>
