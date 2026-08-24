<script setup lang="ts">
import {computed, onBeforeUnmount, ref} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import AutoDeleteDurationWheel, {type AutoDeleteDurationWheelOption} from '@components/vueTabs/AutoDeleteDurationWheel.vue';
import {
  createCustomAutoDeleteOptions,
  getAutoDeleteOptionLabel
} from '@components/vueTabs/autoDeleteMessagesModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

const props = defineProps<{
  initialPeriod: number,
  descriptionLangKey: LangPackKey,
  onChange: (period: number) => void
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const period = ref(props.initialPeriod || 0);

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const options = computed<AutoDeleteDurationWheelOption[]>(() => [
  {
    value: 0,
    label: t('Never')
  },
  ...createCustomAutoDeleteOptions().map((option) => ({
    value: option.value,
    label: getAutoDeleteOptionLabel(option, t('Never'))
  }))
]);

function onWheelChange(value: number) {
  period.value = value;
  props.onChange(value);
}

onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
div.auto-delete-custom-time-content(data-testid="auto-delete-custom-time-content")
  .auto-delete-custom-time-description {{ t(props.descriptionLangKey) }}
  AutoDeleteDurationWheel(:value="period" :options="options" @change="onWheelChange")
</template>

<style lang="scss">
.auto-delete-custom-time-content {
  padding: 0 12px;
}

.auto-delete-custom-time-description {
  margin-bottom: 1rem;
}
</style>
