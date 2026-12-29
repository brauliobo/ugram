<script setup>
import {computed, onBeforeUnmount, onMounted, shallowRef} from 'vue';
import {formatVideoTrimDuration} from '@components/mediaEditor/canvas/playbackController';
import '@components/mediaEditor/mediaEditor.scss';
import StandardRange from '@/vue/common/StandardRange.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsStack from '@/vue/common/DsStack.vue';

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
const unsubscribe = props.controller.subscribe((nextState) => state.value = nextState);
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
.media-editor__video-controls-native.video-controls-container(:class="{'media-editor__video-controls--dragging': state.dragging}" :style="timelineStyle")
  DsStack.media-editor__video-controls-native-inner.video-controls-inner(direction="row" gap="md")
    video.media-editor__video-source(ref="video" playsinline preload="auto")
    button.btn-icon.video-controls-icon-btn.video-controls-mute-btn(
      v-if="!state.isVideoAvatarMode"
      :aria-label="state.muted ? labels.unmute : labels.mute"
      :aria-pressed="state.muted"
      :class="{'is-muted': state.muted}"
      type="button"
      @click="controller.setMuted(!state.muted)"
    )
      DsIcon(:name="state.muted ? 'volume_off' : 'volume_up'")
    .media-editor__video-timeline.video-controls-frames(
      ref="timeline"
      :aria-label="labels.timeline"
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
      StandardRange.media-editor__video-range(
        input-class="media-editor__video-trim-input media-editor__video-trim-input--start"
        :aria-label="labels.trimStart"
        :max="state.cropEnd"
        :min="0"
        :step="0.001"
        :model-value="state.cropStart"
        @input="controller.setCrop(Number($event), state.cropEnd, 'start')"
        @pointerdown="controller.startScrub('start')"
        @pointerup="controller.endScrub()"
      )
      StandardRange.media-editor__video-range(
        input-class="media-editor__video-trim-input media-editor__video-trim-input--end"
        :aria-label="labels.trimEnd"
        :min="state.cropStart"
        :max="1"
        :step="0.001"
        :model-value="state.cropEnd"
        @input="controller.setCrop(state.cropStart, Number($event), 'end')"
        @pointerdown="controller.startScrub('end')"
        @pointerup="controller.endScrub()"
      )
      StandardRange.media-editor__video-range(
        input-class="media-editor__video-playhead"
        :aria-label="labels.seek"
        :aria-value-text="durationLabel"
        :max="state.cropEnd"
        :min="state.cropStart"
        :step="0.001"
        :model-value="state.currentTime"
        @input="controller.seek(Number($event))"
        @pointerdown="controller.startScrub('playhead')"
        @pointerup="controller.endScrub()"
      )
      StandardRange.media-editor__video-range(
        v-if="state.isVideoAvatarMode"
        input-class="media-editor__video-cover-input"
        :aria-label="labels.cover"
        :max="state.cropEnd"
        :min="state.cropStart"
        :step="0.001"
        :model-value="state.thumbnailPosition"
        @input="controller.setThumbnail(Number($event))"
      )
      output.media-editor__video-duration(aria-live="polite") {{ durationLabel }}
    button.btn-icon.video-controls-icon-btn.video-controls-play-btn(
      :aria-label="state.isPlaying ? labels.pause : labels.play"
      :aria-pressed="state.isPlaying"
      type="button"
      @click="controller.toggle()"
    )
      svg(aria-hidden="true" height="24" viewBox="0 0 24 24" width="24")
        path(v-if="state.isPlaying" d="M6 4h4v16H6zm8 0h4v16h-4z" fill="currentColor")
        path(v-else d="M7 4v16l12-8z" fill="currentColor")
</template>

<style scoped lang="scss">
@use '../../scss/mixins' as *;

.video-controls-container {
  position: absolute;
  touch-action: none;
  bottom: 0;
  left: var(--ds-pct-50);
  max-width: 100%;
  padding: var(--ds-space-6) var(--ds-space-2);
  transform: translateX(var(--ds-pct-neg-50));
  animation: container-fade-in var(--ds-duration-md) forwards;
  --handle-width: var(--ds-space-2-25);
  --cropper-default-bg: var(--ds-color-gray-900);
  --cropper-color: var(--ds-color-white);
}

@keyframes container-fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.video-controls-inner {
  height: var(--ds-space-12);
  width: var(--ds-size-600);
  max-width: 100%;
}

.video-controls-icon-btn {
  flex: none;
  overflow: hidden;
  padding: var(--ds-space-3);
  color: var(--ds-color-white);
}

.video-controls-mute-btn {
  --bg-color: var(--ds-color-gray-700);
  --mult: 1;
  background-color: var(--bg-color);

  @include hover-global(hsl(from var(--bg-color) h s calc(l + 7 * var(--mult))), background-color, true);

  &.is-muted {
    --bg-color: var(--ds-color-white);
    --mult: -2;
    --ripple-color: var(--ds-black-18);
    color: var(--ds-color-black);
  }
}

.video-controls-frames {
  position: relative;
  height: 100%;
  flex: 1;
}

.video-controls-play-btn {
  background-color: var(--primary-color);

  @include hover-global(hsl(from var(--primary-color) h s calc(l - 7)), background-color, true);
}

.media-editor__video-range {
  position: absolute;
  inset: 0;
  height: 100%;
  pointer-events: none;
}
</style>
