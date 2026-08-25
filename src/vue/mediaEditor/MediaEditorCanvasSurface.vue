<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, shallowRef, watch} from 'vue';
import MediaEditorCropScene from '@/vue/mediaEditor/MediaEditorCropScene.vue';
import MediaEditorRotationWheel from '@/vue/mediaEditor/MediaEditorRotationWheel.vue';
import MediaEditorSceneLayers from '@/vue/mediaEditor/MediaEditorSceneLayers.vue';
import MediaEditorVideoTimeline from '@/vue/mediaEditor/MediaEditorVideoTimeline.vue';
import '@components/mediaEditor/mediaEditor.scss';

const props = defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  playbackController: {type: Object, default: undefined},
  sceneController: {type: Object, required: true},
  source: {type: [Blob, String], default: undefined},
  stickerManager: {type: Object, required: true}
});
const emit = defineEmits(['ready', 'timelineReady']);

const brushCanvas = shallowRef();
const imageCanvas = shallowRef();
const resizeHandles = shallowRef();
const scene = shallowRef();
const sceneState = shallowRef(props.sceneController.getState());
const state = shallowRef(props.controller.getState());
const surface = shallowRef();
const unsubscribe = props.controller.subscribe(nextState => {
  state.value = nextState;
  props.sceneController.setViewport(nextState);
});
const unsubscribeScene = props.sceneController.subscribe(nextState => sceneState.value = nextState);
const bitmapHeight = computed(() => Math.max(1, Math.round(state.value.canvasSize[1] * state.value.pixelRatio)));
const bitmapWidth = computed(() => Math.max(1, Math.round(state.value.canvasSize[0] * state.value.pixelRatio)));

watch([bitmapHeight, bitmapWidth], async() => {
  await nextTick();
  props.sceneController.resizeCanvases();
});

onMounted(() => {
  props.controller.registerCanvas(imageCanvas.value);
  props.controller.registerCanvas(brushCanvas.value);
  void props.sceneController.bindImageCanvas(imageCanvas.value);
  props.sceneController.bindBrushCanvas(brushCanvas.value);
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
  unsubscribeScene();
  props.sceneController.dispose();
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
  @keydown="sceneController.handleKeydown($event)"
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
    @pointerdown.stop="sceneController.startBrush($event)"
    @pointermove.stop="sceneController.moveBrush($event)"
    @pointerup.stop="sceneController.endBrush($event)"
    @pointercancel.stop="sceneController.endBrush($event)"
  )
  MediaEditorSceneLayers(
    ref="scene"
    :controller="sceneController"
    :labels="labels"
    :state="sceneState"
    :sticker-manager="stickerManager"
  )
  MediaEditorCropScene(:controller="sceneController" :labels="labels" :state="sceneState")
  .media-editor__preview-brush-size(
    v-if="sceneState.previewBrushSize"
    :style="{height: `${sceneState.previewBrushSize}px`, width: `${sceneState.previewBrushSize}px`}"
  )
  MediaEditorRotationWheel(:controller="sceneController" :labels="labels" :state="sceneState")
  .media-editor__resize-handles-overlay(ref="resizeHandles" aria-hidden="true" data-layer="resize-handles")
  MediaEditorVideoTimeline(
    v-if="playbackController"
    :controller="playbackController"
    :labels="labels.playback"
    :source="source"
    @timeline-ready="emit('timelineReady', $event)"
  )
</template>
