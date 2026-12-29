<script setup>
import {onBeforeUnmount} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import StoriesProfileGrid from '@components/stories/StoriesProfileGrid.vue';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsStack from '@/vue/common/DsStack.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();

function t(key) {
  return i18n.t(key);
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
DsPopupLayout.choose-story-popup(gap="sm" data-testid="choose-story-popup-content")
  template(#header="")
    DsStack.choose-story-header(direction="row" align="center" gap="md")
      button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
        DsIcon(name="close" size="lg")
      h2.choose-story-title {{ t('Stories.Albums.AddToAlbum') }}
  DsStateBlock(v-if="props.popupProps.loading" kind="loading" :message="t('Loading')")
  DsStateBlock(v-else-if="!props.popupProps.storyController" kind="empty" :message="t('NoResults')")
  .choose-story-grid(v-else="")
    StoriesProfileGrid(
      :controller="props.popupProps.storyController"
      :selection="props.popupProps.selection"
      :on-selection-change="props.popupProps.onSelectionChange"
    )
  template(#footer="")
    DsStack.choose-story-footer(direction="row" justify="end" gap="sm" full-width)
      DsButton(variant="secondary" @click="props.popupProps.onCancel()") {{ t('Cancel') }}
      DsButton(variant="primary" :disabled="!props.popupProps.canConfirm" @click="props.popupProps.onConfirm()") {{ t('Confirm') }}
</template>

<style scoped>
.choose-story-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  height: calc(var(--100vh) - var(--ds-size-100));
  max-height: calc(100vh - var(--ds-space-8));
}

.choose-story-header {
  padding: var(--ds-space-4);
}

.choose-story-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.choose-story-grid {
  min-height: 0;
  padding: 0;
  overflow: auto;
}

.choose-story-footer {
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-4);
}
</style>
