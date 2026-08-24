<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {FormatterArguments, LangPackKey} from '@lib/langPack';
import {createI18nAdapter} from '@/vue/adapters';
import type {TwoFactorTabBridge} from '@components/vueTabs/twoFactorAuthModel';
import {mountTwoFactorTab} from '@components/vueTabs/twoFactorAuthModel';

const props = defineProps<{
  tab: TwoFactorTabBridge,
  variant: string,
  caption?: LangPackKey,
  captionArgs?: FormatterArguments,
  testId?: string
}>();

const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
let cleanup: (() => void) | undefined;

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key, props.captionArgs);
}

onMounted(() => {
  cleanup = mountTwoFactorTab(props.tab, props.variant);
});

onBeforeUnmount(() => cleanup?.());
</script>

<template lang="pug">
div.two-factor-section(:data-testid="props.testId")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section.no-delimiter
        .sidebar-left-section-content
          slot
        .sidebar-left-section-caption.sidebar-left-section-content(v-if="props.caption") {{ t(props.caption) }}
</template>
