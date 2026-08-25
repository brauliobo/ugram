<script setup vapor>
import {computed} from 'vue';
import MediaEditorSceneLayer from '@/vue/mediaEditor/MediaEditorSceneLayer.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  state: {type: Object, required: true},
  stickerManager: {type: Object, required: true}
});

const active = computed(() => ['adjustments', 'stickers', 'text'].includes(props.state.activeTool));

function addText(event) {
  if(event.target !== event.currentTarget) return;
  if(props.state.selectedLayerId) props.controller.deselect();
  else if(props.state.activeTool === 'text') {
    const bounds = event.currentTarget.getBoundingClientRect();
    props.controller.addText([event.clientX - bounds.left, event.clientY - bounds.top]);
  }
}
</script>

<template lang="pug">
.media-editor__resizable-layers(
  :aria-label="labels.scene"
  :class="{'media-editor__resizable-layers--active': active}"
  data-layer="scene"
)
  .media-editor__resizable-layers-inner(
    :class="{'media-editor__resizable-layers-inner--adjusting': state.isAdjusting}"
    :data-text-cursor="state.activeTool === 'text' && !state.selectedLayerId"
    @click="addText"
  )
    MediaEditorSceneLayer(
      v-for="layer in state.layers"
      :key="layer.id"
      :controller="controller"
      :labels="labels"
      :layer="layer"
      :selected="layer.id === state.selectedLayerId"
      :sticker-manager="stickerManager"
    )
  .media-editor__layer-actions(v-if="state.selectedLayerId" role="toolbar" :aria-label="labels.actions")
    button.btn-icon(type="button" :aria-label="labels.duplicate" @click="controller.duplicateLayer()")
      span.icon.icon-copy
    button.btn-icon(type="button" :aria-label="labels.flip" @click="controller.flipLayer()")
      span.icon.icon-flip_image_horizontal
    button.btn-icon.danger(type="button" :aria-label="labels.delete" @click="controller.deleteLayer()")
      span.icon.icon-delete
</template>
