<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StarGiftsGrid from '@components/stargifts/StarGiftsGrid.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const items = computed(() => props.popupProps.items || []);
const selected = computed(() => props.popupProps.selected || []);
const deselected = computed(() => props.popupProps.deselected || []);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function isSelected(item) {
  const inCollection = props.popupProps.selectedCollectionId && item.saved?.collection_id?.includes(props.popupProps.selectedCollectionId);
  return inCollection ? !deselected.value.includes(item) : selected.value.includes(item);
}

onMounted(() => {
  i18n.subscribe(() => {
    languageVersion.value++;
  }, lifecycle);
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsPopupLayout.choose-gift-popup(
  :scrollable="false"
  gap="none"
  data-testid="choose-gift-popup-content"
)
  template(#header="")
    DsStack.choose-gift-header(direction="row" align="center" gap="md")
      DsButton(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      h2.choose-gift-title {{ t('StarGiftChoose') }}
  DsStack.choose-gift-empty(v-if="props.popupProps.loading" align="center" justify="center") {{ t('Loading') }}
  DsStack.choose-gift-empty(v-else-if="!items.length" align="center" justify="center") {{ t('StarGiftCollectionsEmptyOther') }}
  .choose-gift-grid-wrap(v-else="")
    StarGiftsGrid(
      :items="items"
      :view="'profile'"
      :selected="isSelected"
      :renderer-factory="props.popupProps.rendererFactory"
      :on-click="props.popupProps.onToggle"
    )
  template(#footer="")
    DsStack.choose-gift-footer(direction="row" justify="end" gap="sm" full-width)
      DsButton(variant="secondary" @click="props.popupProps.onCancel()") {{ t('Cancel') }}
      DsButton(variant="primary" @click="props.popupProps.onConfirm()") {{ t('Confirm') }}
</template>

<style scoped>
.choose-gift-popup {
  height: calc(var(--100vh) - var(--ds-size-100));
  width: min(var(--ds-size-480), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  background: var(--surface-color);
  border-radius: var(--ds-radius-xl);
  overflow: hidden;
}

.choose-gift-header {
  padding: var(--ds-space-4);
}

.choose-gift-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.choose-gift-grid-wrap {
  flex: 1 1 auto;
  max-height: calc(var(--100vh) - var(--ds-size-192));
  overflow-y: auto;
  padding-top: var(--ds-space-2);
}

.choose-gift-empty {
  padding: var(--ds-space-12) var(--ds-space-4);
  text-align: center;
  color: var(--secondary-text-color, var(--ds-white-68));
}

.choose-gift-footer {
  padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-4);
}
</style>
