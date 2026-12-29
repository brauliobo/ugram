<script setup>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getMiddleware} from '@helpers/middleware';
import {
  applyStarGiftBackdropStyle,
  renderStarGiftBackdropCanvas
} from '@components/stargifts/stargiftBackdropNative';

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
.stargift-backdrop(ref="root" :class="props.class" data-testid="stargift-backdrop")
  .stargift-backdrop__halo(:class="{'is-small': props.small}")
</template>

<style scoped>
.stargift-backdrop {
  background-color: var(--stargift-backdrop-edge-color);
  transition-property: background-color;
  transition-duration: var(--ds-duration-2xl);
  transition-timing-function: ease-in-out;
  overflow: hidden;
}

.stargift-backdrop__halo {
  width: var(--ds-size-400);
  height: var(--ds-size-400);
  position: absolute;
  left: var(--ds-pct-50);
  transform: translateX(var(--ds-pct-neg-50));
  top: var(--stargift-backdrop-offset-y);
  transition-property: --stargift-backdrop-edge-color, --stargift-backdrop-center-color;
  transition-duration: var(--ds-duration-2xl);
  transition-timing-function: ease-in-out;
  background: radial-gradient(var(--stargift-backdrop-center-color) 0%, var(--stargift-backdrop-edge-color) var(--ds-pct-50));
}

.stargift-backdrop__halo.is-small {
  width: var(--ds-size-200);
  height: var(--ds-size-200);
}
</style>
