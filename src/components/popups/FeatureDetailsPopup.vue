<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const rows = computed(() => props.popupProps.rows || []);
const buttons = computed(() => props.popupProps.buttons || []);
const title = computed(() => props.popupProps.title || '');
const subtitle = computed(() => props.popupProps.subtitle || '');
const caption = computed(() => props.popupProps.caption || {});

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

async function clickButton(button) {
  const result = await button.onClick?.(() => props.controller.requestClose());
  if(result !== false) props.controller.requestClose();
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
DsPopupLayout.feature-details-popup(gap="md" data-testid="feature-details-popup-content")
  template(#header="")
    DsStack(direction="row" align="center" justify="start")
      button.btn-icon.feature-details-close(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
        DsIcon(name="close" size="lg")
  DsStack.feature-details-hero(align="center" gap="sm")
    .feature-details-sticker(aria-hidden="true") {{ props.popupProps.sticker?.emoji || '★' }}
    h2.feature-details-title(v-if="title") {{ title }}
    p.feature-details-subtitle(v-if="subtitle") {{ subtitle }}
  ul.feature-details-list
    li(v-for="row in rows" :key="row.title")
      DsRow.feature-details-row(:title="row.title" :subtitle="row.subtitle || ''")
        template(#leading="")
          DsIcon(:name="row.icon" size="2xl" accent)
  DsSection(v-if="caption.title || caption.subtitle" variant="subtle" gap="xs")
    strong(v-if="caption.title") {{ caption.title }}
    p.feature-details-caption-text(v-if="caption.subtitle") {{ caption.subtitle }}
  template(#footer="")
    DsStack(gap="sm" full-width)
      DsButton(
        v-for="button in buttons"
        :key="button.text"
        :variant="button.isSecondary ? 'secondary' : 'primary'"
        size="lg"
        full-width
        @click="clickButton(button)"
      ) {{ button.text }}
</template>

<style scoped>
.feature-details-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  max-height: calc(100vh - var(--ds-space-8));
  padding: var(--ds-space-4);
}

.feature-details-close {
  width: var(--ds-space-10);
  height: var(--ds-space-10);
}

.feature-details-hero {
  text-align: center;
}

.feature-details-sticker {
  display: grid;
  place-items: center;
  width: var(--ds-size-120);
  height: var(--ds-size-120);
  border-radius: var(--ds-radius-round);
  background: var(--secondary-bg-color);
  font-size: var(--ds-text-5xl);
}

.feature-details-title {
  margin: var(--ds-space-2) 0 0;
  font-size: var(--ds-text-3xl);
}

.feature-details-subtitle {
  margin: 0;
  color: var(--secondary-text-color);
}

.feature-details-list {
  display: grid;
  gap: var(--ds-space-2);
  margin: var(--ds-space-2) 0 0;
  padding: 0;
  list-style: none;
}

.feature-details-row {
  padding-inline: 0;
}

.feature-details-caption-text {
  margin: 0;
  color: var(--secondary-text-color);
}
</style>
