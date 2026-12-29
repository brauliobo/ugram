<script setup>
import {onBeforeUnmount, onMounted, shallowRef} from 'vue';
import {createConfettiController} from '@components/confettiController';

const props = defineProps({
  class: {type: String, default: ''}
});
const emit = defineEmits(['end']);
const canvas = shallowRef();
const container = shallowRef();
let controller;

function create(options) {
  return controller?.create(options) || (() => {});
}

onMounted(() => {
  controller = createConfettiController({
    canvas: canvas.value,
    getBounds: () => container.value.getBoundingClientRect(),
    onEnd: () => emit('end')
  });
});
onBeforeUnmount(() => controller?.dispose());
defineExpose({create});
</script>

<template lang="pug">
.confetti-container(ref="container" :class="props.class")
  canvas.confetti-canvas(ref="canvas")
</template>

<style scoped>
.confetti-container {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 1000;
}

.confetti-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
</style>
