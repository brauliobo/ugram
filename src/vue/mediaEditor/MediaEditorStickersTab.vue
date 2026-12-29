<script setup>
import {computed, watch} from 'vue';
import MediaEditorStickerItem from '@/vue/mediaEditor/MediaEditorStickerItem.vue';
import MediaEditorStickerThumb from '@/vue/mediaEditor/MediaEditorStickerThumb.vue';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  manager: {type: Object, required: true},
  state: {type: Object, required: true}
});
const stickers = computed(() => props.state.stickers || {
  activeSet: 'recent',
  filtered: undefined,
  loading: true,
  recent: [],
  sections: [],
  sets: []
});
watch(() => stickers.value.sets, sets => sets.forEach(set => props.controller.stickers.loadSet(set)), {immediate: true});
</script>

<template lang="pug">
.media-editor__native-tab.media-editor__stickers-tab
  .media-editor__stickers-thumb-list-scrollable(v-if="stickers.sets.length")
    .media-editor__stickers-thumb-list(role="toolbar" :aria-label="labels.sets")
      button.media-editor__stickers-recent-button(
        v-if="stickers.recent.length"
        type="button"
        :aria-label="labels.recent"
        :aria-pressed="stickers.activeSet === 'recent' ? 'true' : 'false'"
        :class="{'media-editor__stickers-recent-button--active': stickers.activeSet === 'recent'}"
        @click="controller.stickers.selectSet('recent')"
      )
        span.icon.icon-recent
      MediaEditorStickerThumb(
        v-for="set in stickers.sets"
        :key="set.id"
        :active="stickers.activeSet === String(set.id)"
        :controller="controller.stickers"
        :label="set.title || labels.set"
        :manager="manager"
        :set="set"
      )
  .media-editor__sticker-search
    StandardSearchInput(
      :model-value="stickers.query || ''"
      :aria-label="labels.search"
      :placeholder="labels.search"
      @update:model-value="controller.stickers.search($event)"
    )
  .media-editor__label(v-if="stickers.loading" role="status") {{ labels.loading }}
  .media-editor__label(v-else-if="stickers.error" role="alert") {{ labels.error }}
  template(v-else-if="stickers.filtered")
    .media-editor__stickers-grid
      MediaEditorStickerItem(
        v-for="sticker in stickers.filtered"
        :key="sticker.id"
        :controller="controller.stickers"
        :label="labels.add"
        :manager="manager"
        :sticker="sticker"
      )
  template(v-else)
    .media-editor__label(v-if="stickers.recent.length") {{ labels.recent }}
    .media-editor__stickers-grid(v-if="stickers.recent.length")
      MediaEditorStickerItem(
        v-for="sticker in stickers.recent"
        :key="sticker.id"
        :controller="controller.stickers"
        :label="labels.add"
        :manager="manager"
        :sticker="sticker"
      )
    template(v-for="section in stickers.sections" :key="section.id")
      .media-editor__label {{ section.title }}
      .media-editor__stickers-grid
        MediaEditorStickerItem(
          v-for="sticker in section.documents"
          :key="sticker.id"
          :controller="controller.stickers"
          :label="labels.add"
          :manager="manager"
          :sticker="sticker"
        )
</template>
