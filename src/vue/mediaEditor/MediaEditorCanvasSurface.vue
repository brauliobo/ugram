<script setup vapor>
import {computed, onBeforeUnmount, onMounted, shallowRef} from 'vue';
import MediaEditorVideoTimeline from '@/vue/mediaEditor/MediaEditorVideoTimeline.vue';
import '@components/mediaEditor/mediaEditor.scss';

const props = defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  playbackController: {type: Object, default: undefined},
  source: {type: [Blob, String], default: undefined}
});
const emit = defineEmits(['ready', 'timelineReady']);

const brushCanvas = shallowRef();
const imageCanvas = shallowRef();
const resizeHandles = shallowRef();
const scene = shallowRef();
const state = shallowRef(props.controller.getState());
const surface = shallowRef();
const unsubscribe = props.controller.subscribe(nextState => state.value = nextState);
const bitmapHeight = computed(() => Math.max(1, Math.round(state.value.canvasSize[1] * state.value.pixelRatio)));
const bitmapWidth = computed(() => Math.max(1, Math.round(state.value.canvasSize[0] * state.value.pixelRatio)));

onMounted(() => {
  props.controller.registerCanvas(imageCanvas.value);
  props.controller.registerCanvas(brushCanvas.value);
  props.controller.start({
    keyboardTarget: surface.value,
    resizeObserverFactory: callback => new ResizeObserver(callback),
    surface: surface.value
  });
  emit('ready', {
    brushCanvas: brushCanvas.value,
    imageCanvas: imageCanvas.value,
    resizeHandles: resizeHandles.value,
    scene: scene.value,
    surface: surface.value
  });
  surface.value.focus();
});

onBeforeUnmount(() => {
  unsubscribe();
  props.controller.dispose();
});
</script>

<template lang="pug">
.media-editor__main-canvas.media-editor__canvas-surface(
  ref="surface"
  :aria-label="labels.canvas"
  :data-layout="state.mode"
  :data-tool="state.activeTool"
  :dir="state.direction"
  role="application"
  tabindex="0"
)
  canvas.media-editor__image-canvas(
    ref="imageCanvas"
    :aria-label="labels.image"
    :height="bitmapHeight"
    :width="bitmapWidth"
  )
  canvas.media-editor__brush-canvas(
    ref="brushCanvas"
    :aria-label="labels.paint"
    :class="{'media-editor__brush-canvas--active': state.activeTool === 'brush'}"
    :height="bitmapHeight"
    :width="bitmapWidth"
  )
  .media-editor__resizable-layers(
    ref="scene"
    :aria-label="labels.scene"
    :class="{'media-editor__resizable-layers--active': ['adjustments', 'stickers', 'text'].includes(state.activeTool)}"
    data-layer="scene"
  )
  .media-editor__crop-handles.media-editor__canvas-crop-overlay(
    :aria-hidden="state.activeTool !== 'crop'"
    :class="{'media-editor__crop-handles--hidden': state.activeTool !== 'crop'}"
    data-layer="crop"
  )
  .media-editor__resize-handles-overlay(ref="resizeHandles" data-layer="resize-handles")
  MediaEditorVideoTimeline(
    v-if="playbackController"
    :controller="playbackController"
    :labels="labels.playback"
    :source="source"
    @timeline-ready="emit('timelineReady', $event)"
  )
</template>
