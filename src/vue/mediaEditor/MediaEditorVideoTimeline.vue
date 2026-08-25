<script setup vapor>
import {computed, onBeforeUnmount, onMounted, shallowRef} from 'vue';
import {formatVideoTrimDuration} from '@components/mediaEditor/canvas/playbackController';
import styles from '@components/mediaEditor/canvas/videoControls.module.scss';
import '@components/mediaEditor/mediaEditor.scss';

const props = defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  source: {type: [Blob, String], default: undefined}
});
const emit = defineEmits(['timelineReady']);

const state = shallowRef(props.controller.getState());
const timeline = shallowRef();
const timelineCanvas = shallowRef();
const video = shallowRef();
const unsubscribe = props.controller.subscribe(nextState => state.value = nextState);
let timelineObserver;
const durationLabel = computed(() => formatVideoTrimDuration(state.value.cropLength, state.value.duration));
const timelineStyle = computed(() => ({
  '--crop-end-offset': `${(1 - state.value.cropEnd) * 100}%`,
  '--crop-start-offset': `${state.value.cropStart * 100}%`,
  '--crop-width': `${state.value.cropLength * 100}%`
}));

function positionAt(event) {
  const bounds = timeline.value.getBoundingClientRect();
  const physical = Math.min(1, Math.max(0, (event.clientX - bounds.left) / Math.max(1, bounds.width)));
  return getComputedStyle(timeline.value).direction === 'rtl' ? 1 - physical : physical;
}

function beginPointer(kind, event) {
  if(event.button !== undefined && event.button !== 0) return;
  event.currentTarget.setPointerCapture?.(event.pointerId);
  props.controller.startScrub(kind);
  props.controller.scrub(kind, positionAt(event));
}

function movePointer(kind, event) {
  if(!event.currentTarget.hasPointerCapture?.(event.pointerId)) return;
  props.controller.scrub(kind, positionAt(event));
}

function endPointer(event) {
  if(event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture?.(event.pointerId);
  props.controller.endScrub();
}

function inputNumber(event) {
  return event.currentTarget.valueAsNumber;
}

function renderTimeline() {
  const bounds = timeline.value.getBoundingClientRect();
  const pixelRatio = Math.max(1, globalThis.devicePixelRatio || 1);
  timelineCanvas.value.width = Math.max(1, Math.round(bounds.width * pixelRatio));
  timelineCanvas.value.height = Math.max(1, Math.round(bounds.height * pixelRatio));
  props.controller.bindTimeline(timelineCanvas.value);
}

onMounted(() => {
  props.controller.bindVideo(video.value, props.source);
  renderTimeline();
  timelineObserver = new ResizeObserver(renderTimeline);
  timelineObserver.observe(timeline.value);
  props.controller.start({keyboardTarget: video.value.ownerDocument});
  emit('timelineReady', {canvas: timelineCanvas.value, video: video.value});
});

onBeforeUnmount(() => {
  timelineObserver?.disconnect();
  unsubscribe();
  props.controller.dispose();
});
</script>

<template lang="pug">
.media-editor__video-controls-native(:class="[styles.Container, {'media-editor__video-controls--dragging': state.dragging}]" :style="timelineStyle")
  .media-editor__video-controls-native-inner(:class="styles.InnerContainer")
    video.media-editor__video-source(ref="video" playsinline preload="auto")
    button.btn-icon(
      v-if="!state.isVideoAvatarMode"
      :aria-label="state.muted ? labels.unmute : labels.mute"
      :aria-pressed="state.muted"
      :class="[styles.IconButton, styles.MuteButton, {[styles.muted]: state.muted}]"
      type="button"
      @click="controller.setMuted(!state.muted)"
    )
      span.tgico(:class="state.muted ? 'tgico-volume_off' : 'tgico-volume_up'" aria-hidden="true")
    .media-editor__video-timeline(
      ref="timeline"
      :aria-label="labels.timeline"
      :class="styles.Frames"
      role="group"
    )
      canvas.media-editor__video-timeline-frames(ref="timelineCanvas" aria-hidden="true")
      .media-editor__video-timeline-dim.media-editor__video-timeline-dim--start(aria-hidden="true")
      .media-editor__video-timeline-dim.media-editor__video-timeline-dim--end(aria-hidden="true")
      .media-editor__video-timeline-selection(
        aria-hidden="true"
        @pointercancel="endPointer"
        @pointerdown="beginPointer('window', $event)"
        @pointermove="movePointer('window', $event)"
        @pointerup="endPointer"
      )
      input.media-editor__video-trim-input.media-editor__video-trim-input--start(
        :aria-label="labels.trimStart"
        :max="state.cropEnd"
        min="0"
        step="0.001"
        type="range"
        :value="state.cropStart"
        @input="controller.setCrop(inputNumber($event), state.cropEnd, 'start')"
        @pointerdown="controller.startScrub('start')"
        @pointerup="controller.endScrub()"
      )
      input.media-editor__video-trim-input.media-editor__video-trim-input--end(
        :aria-label="labels.trimEnd"
        :min="state.cropStart"
        max="1"
        step="0.001"
        type="range"
        :value="state.cropEnd"
        @input="controller.setCrop(state.cropStart, inputNumber($event), 'end')"
        @pointerdown="controller.startScrub('end')"
        @pointerup="controller.endScrub()"
      )
      input.media-editor__video-playhead(
        :aria-label="labels.seek"
        :aria-valuetext="durationLabel"
        :max="state.cropEnd"
        :min="state.cropStart"
        step="0.001"
        type="range"
        :value="state.currentTime"
        @input="controller.seek(inputNumber($event))"
        @pointerdown="controller.startScrub('playhead')"
        @pointerup="controller.endScrub()"
      )
      input.media-editor__video-cover-input(
        v-if="state.isVideoAvatarMode"
        :aria-label="labels.cover"
        :max="state.cropEnd"
        :min="state.cropStart"
        step="0.001"
        type="range"
        :value="state.thumbnailPosition"
        @input="controller.setThumbnail(inputNumber($event))"
      )
      output.media-editor__video-duration(aria-live="polite") {{ durationLabel }}
    button.btn-icon(
      :aria-label="state.isPlaying ? labels.pause : labels.play"
      :aria-pressed="state.isPlaying"
      :class="[styles.IconButton, styles.PlayButton]"
      type="button"
      @click="controller.toggle()"
    )
      svg(aria-hidden="true" height="24" viewBox="0 0 24 24" width="24")
        path(v-if="state.isPlaying" d="M6 4h4v16H6zm8 0h4v16h-4z" fill="currentColor")
        path(v-else d="M7 4v16l12-8z" fill="currentColor")
</template>
