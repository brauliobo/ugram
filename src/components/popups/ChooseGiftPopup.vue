<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import StarGiftsGrid from '@components/stargifts/StarGiftsGrid.vue';
import styles from './chooseGiftPopup.module.scss';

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
const closeIcon = getIconContent('close');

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
div(:class="styles.popup" data-testid="choose-gift-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    h2 {{ t('StarGiftChoose') }}
  div(v-if="props.popupProps.loading" :class="styles.empty") {{ t('Loading') }}
  div(v-else-if="!items.length" :class="styles.empty") {{ t('StarGiftCollectionsEmptyOther') }}
  div(v-else :class="styles.gridWrap")
    StarGiftsGrid(
      :items="items"
      :view="'profile'"
      :selected="isSelected"
      :renderer-factory="props.popupProps.rendererFactory"
      :on-click="props.popupProps.onToggle"
    )
  footer(:class="styles.footer")
    button.btn-secondary(type="button" @click="props.popupProps.onCancel()") {{ t('Cancel') }}
    button.btn-primary(type="button" @click="props.popupProps.onConfirm()") {{ t('Confirm') }}
</template>
