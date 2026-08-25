<script setup vapor>
import {onBeforeUnmount} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import StoriesProfileGrid from '@components/stories/StoriesProfileGrid.vue';
import styles from './chooseStoryPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();

function t(key) {
  return i18n.t(key);
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="choose-story-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") ×
    h2 {{ t('Stories.Albums.AddToAlbum') }}
  .choose-story-grid(:class="styles.body")
    StoriesProfileGrid(
      :controller="props.popupProps.storyController"
      :selection="props.popupProps.selection"
      :on-selection-change="props.popupProps.onSelectionChange"
    )
  footer(:class="styles.footer")
    button.btn-secondary(type="button" @click="props.popupProps.onCancel()") {{ t('Cancel') }}
    button.btn-primary(type="button" :disabled="!props.popupProps.canConfirm" @click="props.popupProps.onConfirm()") {{ t('Confirm') }}
</template>
