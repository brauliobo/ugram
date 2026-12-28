<script setup vapor>
import {onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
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
  .passkey-feature-row(v-for="row in rows" :key="row.title")
    span.passkey-feature-icon.tgico(:class="'tgico-' + row.icon" aria-hidden="true") {{ getIconContent(row.icon) }}
    .passkey-feature-copy
      .passkey-feature-row-title {{ t(row.title) }}
      .passkey-feature-row-subtitle {{ t(row.subtitle) }}
  .passkey-feature-error(v-if="error" role="alert" data-testid="passkey-feature-error") {{ t('Passkey.CreationError') }}
  .passkey-feature-footer
    button.btn-primary.btn-color-primary(type="button" data-testid="passkey-feature-create" :disabled="loading" @click="create" v-if="props.supported") {{ t('Passkey.Create') }}
    button.btn-primary.btn-secondary.btn-primary-transparent.primary(type="button" data-testid="passkey-feature-cancel" :disabled="loading" @click="props.onClose") {{ t(props.supported ? 'Passkey.Skip' : 'Passkey.Unsupported') }}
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

.passkey-feature-subtitle,
.passkey-feature-row-subtitle {
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size);
  line-height: var(--type-caption-leading);
}

.passkey-feature-subtitle {
  margin: 0;
}

.passkey-feature-row {
  position: relative;
  display: flex;
  gap: var(--ds-space-4);
  margin-top: var(--ds-space-3);
  min-height: var(--ds-space-12);
  align-items: center;
}

.passkey-feature-icon {
  width: var(--ds-space-11);
  flex: 0 0 var(--ds-space-11);
  color: var(--primary-color);
  font-size: var(--ds-text-3xl);
  text-align: center;
}

.passkey-feature-row-title {
  font-weight: var(--font-weight-bold);
}

.passkey-feature-error {
  margin-top: var(--ds-space-3);
  color: var(--danger-color);
  text-align: center;
}

.passkey-feature-footer {
  display: grid;
  gap: var(--ds-space-2);
  padding-top: var(--ds-space-6);
}

.passkey-feature-footer button {
  min-height: var(--ds-space-12);
}
</style>
