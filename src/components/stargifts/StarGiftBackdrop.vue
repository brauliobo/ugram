<script setup vapor>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getMiddleware} from '@helpers/middleware';
import {
  applyStarGiftBackdropStyle,
  renderStarGiftBackdropCanvas
} from '@components/stargifts/stargiftBackdropNative';
import styles from '@components/stargifts/stargiftBackdrop.module.scss';

const props = defineProps({
  backdrop: {type: Object, default: undefined},
  canvasClass: {type: String, default: undefined},
  class: {type: String, default: undefined},
  patternEmoji: {type: [Number, String, Object], default: undefined},
  small: {type: Boolean, default: false}
});
const root = ref();
const middlewareHelper = getMiddleware();
let renderToken = 0;

async function render() {
  const element = root.value;
  const backdrop = props.backdrop;
  const token = ++renderToken;
  if(!element)
    return;
  element.querySelectorAll('canvas').forEach((canvas) => canvas.remove());
  if(!backdrop) {
    element.style.removeProperty('--stargift-backdrop-edge-color');
    element.style.removeProperty('--stargift-backdrop-center-color');
    return;
  }
  applyStarGiftBackdropStyle(element, backdrop);
  const canvas = await renderStarGiftBackdropCanvas({
    backdrop,
    canvasClass: props.canvasClass,
    middleware: middlewareHelper.get(),
    patternEmoji: props.patternEmoji,
    small: props.small
  });
  if(token !== renderToken || !element || !middlewareHelper.get())
    return;
  if(canvas)
    element.prepend(canvas);
}

onMounted(() => void render());
watch(() => [props.backdrop, props.canvasClass, props.patternEmoji, props.small], () => void render());
onBeforeUnmount(() => {
  renderToken++;
  middlewareHelper.destroy();
});
</script>

<template lang="pug">
div(ref="root" :class="[styles.wrap, props.class]" data-testid="stargift-backdrop")
  div(:class="[styles.halo, props.small && styles.haloSmall]")
</template>
