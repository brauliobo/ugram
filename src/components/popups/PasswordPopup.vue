<script setup>
import {onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import TextField from '@/vue/common/inputs/TextField.vue';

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
Stack.password-popup-content(gap="md")
  TextField(
    :model-value="password"
    :label="hint || t('PleaseEnterCurrentPassword')"
    autofocus
    :type="visible ? 'text' : 'password'"
    autocomplete="current-password"
    input-test-id="password-popup-input"
    @input="handleInput"
  )
    template(#trailing="")
      Button.password-popup-toggle(
        variant="subtle"
        size="sm"
        :icon="visible ? 'eye2' : 'eye1'"
        icon-only
        :aria-label="t(visible ? 'Hide' : 'Show')"
        :aria-pressed="visible"
        @click="visible = !visible"
      )
  Button.password-popup-recovery(
    v-if="recoveryAvailable && onRecovery"
    variant="ghost"
    size="sm"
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
