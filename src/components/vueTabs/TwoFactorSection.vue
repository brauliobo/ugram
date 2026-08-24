<script setup>import { onBeforeUnmount, onMounted, ref } from 'vue';
import { createI18nAdapter } from '@/vue/adapters';
import { mountTwoFactorTab } from '@components/vueTabs/twoFactorAuthModel';
const props = defineProps({
    tab: { type: Object, required: true },
    variant: { type: String, required: true },
    caption: { type: null, required: false },
    captionArgs: { type: Array, required: false },
    testId: { type: String, required: false }
});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
let cleanup;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key, props.captionArgs);
}
onMounted(() => {
    cleanup = mountTwoFactorTab(props.tab, props.variant);
});
onBeforeUnmount(() => cleanup === null || cleanup === void 0 ? void 0 : cleanup());</script>

<template lang="pug">
div.two-factor-section(:data-testid="props.testId")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section.no-delimiter
        .sidebar-left-section-content
          slot
        .sidebar-left-section-caption.sidebar-left-section-content(v-if="props.caption") {{ t(props.caption) }}
</template>
