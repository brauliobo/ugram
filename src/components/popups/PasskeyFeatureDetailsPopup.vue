<script setup>
import {onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import Row from '@/vue/common/layout/Row.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  supported: {type: Boolean, required: true},
  onClose: {type: Function, required: true},
  onCreation: {type: Function, required: false},
  onError: {type: Function, required: false},
  staticVisuals: {type: Boolean, required: false}
});
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const loading = ref(false);
const error = ref(false);
const rows = [
  {icon: 'key', title: 'Passkey.Row1.Title', subtitle: 'Passkey.Row1.Subtitle'},
  {icon: 'faceid', title: 'Passkey.Row2.Title', subtitle: 'Passkey.Row2.Subtitle'},
  {icon: 'lock', title: 'Passkey.Row3.Title', subtitle: 'Passkey.Row3.Subtitle'}
];

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

async function create() {
  if(loading.value) return;
  loading.value = true;
  error.value = false;
  try {
    const passkey = await props.controller.register();
    props.onCreation?.(passkey);
    props.onClose();
  } catch(_) {
    error.value = true;
    props.onError?.();
  } finally {
    loading.value = false;
  }
}
i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
.passkey-feature(data-testid="passkey-feature-popup" :aria-busy="loading")
  .passkey-feature-header
    PasscodeLottie(v-if="!props.staticVisuals" name="key" :size="120")
    .passkey-feature-placeholder(v-else aria-hidden="true") 🔑
    h2.passkey-feature-title {{ t('Passkey.Title') }}
    p.passkey-feature-subtitle {{ t('Passkey.Subtitle') }}
  Stack.passkey-feature-rows(gap="xs" full-width)
    Row(
      v-for="row in rows"
      :key="row.title"
      :title="t(row.title)"
      :subtitle="t(row.subtitle)"
    )
      template(#leading="")
        Icon(:name="row.icon" size="2xl" accent)
  StateBlock(
    v-if="error"
    kind="error"
    compact
    test-id="passkey-feature-error"
    :message="t('Passkey.CreationError')"
  )
  Stack.passkey-feature-footer(gap="sm" full-width)
    Button(
      v-if="props.supported"
      variant="primary"
      size="lg"
      full-width
      test-id="passkey-feature-create"
      :disabled="loading"
      :loading="loading"
      @click="create"
    ) {{ t('Passkey.Create') }}
    Button(
      variant="ghost"
      size="lg"
      full-width
      test-id="passkey-feature-cancel"
      :disabled="loading"
      @click="props.onClose"
    ) {{ t(props.supported ? 'Passkey.Skip' : 'Passkey.Unsupported') }}
</template>

<style lang="scss">
.passkey-feature {
  padding: var(--ds-space-4);
}

.passkey-feature-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.passkey-feature-placeholder {
  font-size: var(--ds-text-5xl);
}

.passkey-feature-title {
  margin: var(--ds-space-2) 0 var(--ds-space-1);
  font-size: var(--type-display-size);
  line-height: var(--type-display-leading);
}

.passkey-feature-subtitle {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size);
  line-height: var(--type-caption-leading);
}

.passkey-feature-rows {
  margin-top: var(--ds-space-3);
}

.passkey-feature-footer {
  padding-top: var(--ds-space-6);
}
</style>
