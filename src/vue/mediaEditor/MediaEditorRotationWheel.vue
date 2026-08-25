<script setup vapor>
import {computed, shallowRef} from 'vue';

const props = defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  state: {type: Object, required: true}
});

const startX = shallowRef();
const value = computed(() => Math.round(props.state.fineRotation * 180 / Math.PI));

function start(event) {
  startX.value = event.clientX;
  props.controller.startRotation();
  event.currentTarget.setPointerCapture?.(event.pointerId);
}

function move(event) {
  if(startX.value === undefined) return;
  props.controller.rotateWheel(event.clientX - startX.value);
  startX.value = event.clientX;
}

function end(event) {
  startX.value = undefined;
  props.controller.endRotation();
  event.currentTarget.releasePointerCapture?.(event.pointerId);
}
</script>

<template lang="pug">
.media-editor__rotation-wheel(v-show="state.activeTool === 'crop'" :dir="state.direction")
  button.btn-icon.media-editor__rotation-wheel-button(type="button" :aria-label="labels.rotate" @click="controller.rotateQuarter()")
    span.icon.icon-rotate
  .media-editor__rotation-wheel-swiper-wrapper
    .media-editor__rotation-wheel-swiper(
      role="slider"
      tabindex="0"
      :aria-label="labels.rotation"
      :aria-valuenow="Math.round(state.fineRotation * 180 / Math.PI)"
      aria-valuemin="-45"
      aria-valuemax="45"
      :style="{'--moved': `${state.rotationWheelOffset}px`}"
      @pointerdown="start"
      @pointermove="move"
      @pointerup="end"
      @pointercancel="end"
    )
      .media-editor__rotation-wheel-labels
        .media-editor__rotation-wheel-label(v-for="degree in 13" :key="degree")
          .media-editor__rotation-wheel-label-number {{ (degree - 7) * 15 }}
      .media-editor__rotation-wheel-dots
        .media-editor__rotation-wheel-dot(v-for="dot in 97" :key="dot")
  .media-editor__rotation-wheel-value
    .media-editor__rotation-wheel-value-number {{ value }}
  svg.media-editor__rotation-wheel-arrow(width="6" height="4" viewBox="0 0 6 4" fill="none" aria-hidden="true")
    path(d="M2.29289 .707106.28033 2.71967C-.192143 3.19214.142482 4 .81066 4h4.37868c.66818 0 1.0028-.80786.53033-1.28033L3.70711.707107c-.39053-.390524-1.02369-.390525-1.41422-.000001Z" fill="white")
  button.btn-icon.media-editor__rotation-wheel-button(type="button" :aria-label="labels.flipImage" @click="controller.flipImage()")
    span.icon.icon-flip_image_horizontal
</template>
