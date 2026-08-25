<script setup vapor>
import MediaEditorStickerMedia from '@/vue/mediaEditor/MediaEditorStickerMedia.vue';

const props = defineProps({
  active: {type: Boolean, default: false},
  controller: {type: Object, required: true},
  label: {type: String, required: true},
  set: {type: Object, required: true},
  manager: {type: Object, required: true}
});
</script>

<template lang="pug">
button.media-editor__stickers-set-thumb(
  type="button"
  :aria-label="label"
  :aria-pressed="active ? 'true' : 'false'"
  :class="{'media-editor__stickers-set-thumb--active': active}"
  @click="controller.selectSet(set.id)"
)
  MediaEditorStickerMedia(:set="set" :manager="manager" :size="30")
</template>
