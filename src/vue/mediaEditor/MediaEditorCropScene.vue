<script setup vapor>
import {computed} from 'vue';

const props = defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  state: {type: Object, required: true}
});

const cropStyle = computed(() => ({
  height: `${props.state.cropRect.height}px`,
  left: `${props.state.cropRect.left}px`,
  top: `${props.state.cropRect.top}px`,
  width: `${props.state.cropRect.width}px`
}));
const maskStyle = computed(() => ({
  '--crop-height': `${props.state.cropRect.height}px`,
  '--crop-left': `${props.state.cropRect.left}px`,
  '--crop-top': `${props.state.cropRect.top}px`,
  '--crop-width': `${props.state.cropRect.width}px`,
  opacity: props.state.cropProgress
}));

function start(handle, event) {
  props.controller.startCrop(handle, event);
}
</script>

<template lang="pug">
.media-editor__spotlight-background.media-editor__crop-mask(:style="maskStyle" aria-hidden="true")
.media-editor__crop-handles.media-editor__canvas-crop-overlay(
  :aria-hidden="state.activeTool !== 'crop'"
  :aria-label="labels.crop"
  :class="{'media-editor__crop-handles--hidden': state.activeTool !== 'crop'}"
  :style="cropStyle"
  data-layer="crop"
  role="group"
  @wheel.prevent="controller.zoomCrop($event.deltaY)"
  @pointerdown="start([0, 0], $event)"
  @pointermove="controller.moveCrop($event)"
  @pointerup="controller.endCrop($event)"
  @pointercancel="controller.endCrop($event)"
)
  .media-editor__crop-handles-line-h.crop-grid-h-one
  .media-editor__crop-handles-line-h.crop-grid-h-two
  .media-editor__crop-handles-line-v.crop-grid-v-one
  .media-editor__crop-handles-line-v.crop-grid-v-two
  button.media-editor__crop-handles-side.media-editor__crop-handles-side--w(type="button" :aria-label="labels.resize" @pointerdown.stop="start([-1, 0], $event)")
  button.media-editor__crop-handles-side.media-editor__crop-handles-side--n(type="button" :aria-label="labels.resize" @pointerdown.stop="start([0, -1], $event)")
  button.media-editor__crop-handles-side.media-editor__crop-handles-side--e(type="button" :aria-label="labels.resize" @pointerdown.stop="start([1, 0], $event)")
  button.media-editor__crop-handles-side.media-editor__crop-handles-side--s(type="button" :aria-label="labels.resize" @pointerdown.stop="start([0, 1], $event)")
  button.media-editor__crop-handles-circle.media-editor__crop-handles-circle--nw(type="button" :aria-label="labels.resize" @pointerdown.stop="start([-1, -1], $event)")
  button.media-editor__crop-handles-circle.media-editor__crop-handles-circle--ne(type="button" :aria-label="labels.resize" @pointerdown.stop="start([1, -1], $event)")
  button.media-editor__crop-handles-circle.media-editor__crop-handles-circle--sw(type="button" :aria-label="labels.resize" @pointerdown.stop="start([-1, 1], $event)")
  button.media-editor__crop-handles-circle.media-editor__crop-handles-circle--se(type="button" :aria-label="labels.resize" @pointerdown.stop="start([1, 1], $event)")
</template>
