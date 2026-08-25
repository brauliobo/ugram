<script setup vapor>
import MediaEditorStickerMedia from '@/vue/mediaEditor/MediaEditorStickerMedia.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  label: {type: String, required: true},
  sticker: {type: Object, required: true},
  manager: {type: Object, required: true}
});
</script>

<template lang="pug">
button.media-editor__stickers-grid-item(
  type="button"
  :aria-label="label"
  @click="controller.add(sticker)"
)
  MediaEditorStickerMedia(:document="sticker" :manager="manager" :size="72")
</template>
