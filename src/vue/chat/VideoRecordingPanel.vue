<script setup lang="ts">
import {computed} from 'vue';
import type {VideoRecordingPanelState} from '@components/chat/recording/videoRecordingPanel';

const props = defineProps<{state: VideoRecordingPanelState}>();

const STAGE_SIZE = 360;
const STROKE_WIDTH = 3.5;
const radius = STAGE_SIZE / 2 - STROKE_WIDTH * 2;
const circumference = 2 * Math.PI * radius;
const state = props.state;
const progress = computed(() => Math.max(0, Math.min(1, state.progress || 0)));
const dashoffset = computed(() => circumference * (1 - progress.value));
const ringStyle = computed(() => ({
  strokeDasharray: `${circumference} ${circumference}`,
  strokeDashoffset: '' + dashoffset.value
}));
</script>

<template lang="pug">
div.video-recording-stage(:class="{'video-recording-stage--recording': state.mode === 'recording', 'video-recording-stage--paused': state.mode === 'paused', 'video-recording-stage--playing': state.playing}")
  div.video-recording-circle(:style="{width: STAGE_SIZE + 'px', height: STAGE_SIZE + 'px'}")
    video.video-recording-preview(muted autoplay playsinline)
    svg.progress-ring.video-recording-progress-ring(
      :width="STAGE_SIZE"
      :height="STAGE_SIZE"
      style="transform: rotate(-90deg)"
    )
      circle.progress-ring__circle(
        stroke="white"
        stroke-opacity="0.9"
        :stroke-width="STROKE_WIDTH"
        :cx="STAGE_SIZE / 2"
        :cy="STAGE_SIZE / 2"
        :r="radius"
        fill="transparent"
        :style="ringStyle"
      )
</template>
