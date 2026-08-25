<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createConfettiController} from '@components/confettiController';
import styles from '@components/confetti.module.scss';

const props = defineProps({
  class: {type: String, default: ''}
});
const emit = defineEmits(['end']);
const canvas = ref();
const container = ref();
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
div(ref="container" :class="[styles.container, props.class]")
  canvas(ref="canvas" :class="styles.canvas")
</template>
