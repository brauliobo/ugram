<script setup vapor>
import {onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';

const props = defineProps({model: {type: Object, required: true}});
const canvas = ref();
const state = shallowRef(props.model.getState());
let unsubscribe;
let previousFrame;

function draw() {
  const {storyboard, time, visible} = state.value;
  if(!canvas.value || !visible || !storyboard) return;
  const frame = storyboard.frames.find((frame) => time <= frame.time) || storyboard.frames.at(-1);
  if(frame === previousFrame) return;
  previousFrame = frame;
  const context = canvas.value.getContext('2d');
  context.clearRect(0, 0, canvas.value.width, canvas.value.height);
  context.drawImage(
    storyboard.image,
    frame.left, frame.top, storyboard.frameWidth, storyboard.frameHeight,
    0, 0, canvas.value.width, canvas.value.height
  );
}

watch(state, draw, {flush: 'post'});
onMounted(() => {
  unsubscribe = props.model.subscribe((next) => state.value = next);
  draw();
});
onBeforeUnmount(() => unsubscribe?.());
</script>

<template lang="pug">
canvas(
  v-if="state.storyboard"
  ref="canvas"
  data-testid="media-preview"
  aria-hidden="true"
  :width="state.storyboard.frameWidth"
  :height="state.storyboard.frameHeight"
  :style="{width: `${state.storyboard.frameWidth * 1.5}px`, height: `${state.storyboard.frameHeight * 1.5}px`}"
)
</template>
