<script setup vapor>
import {onBeforeUnmount, ref, watch} from 'vue';
import {getMiddleware} from '@helpers/middleware';
import createComposerSelectedEffectRenderer from '@components/chat/composerSelectedEffect';

const props = defineProps({
  initialEffect: {default: undefined},
  renderer: {type: Function, default: undefined}
});

const containerRef = ref(null);
const effect = ref(props.initialEffect);
const visible = ref(false);

let activeMiddlewareHelper;
let renderVersion = 0;
let defaultRenderer;

function disposeActiveRender() {
  activeMiddlewareHelper?.destroy();
  activeMiddlewareHelper = undefined;
}

function getRenderer() {
  if(props.renderer) {
    return props.renderer;
  }
  defaultRenderer ||= createComposerSelectedEffectRenderer();
  return defaultRenderer;
}

function setEffect(nextEffect) {
  if(Object.is(effect.value, nextEffect)) {
    return;
  }
  effect.value = nextEffect;
}

function getEffect() {
  return effect.value;
}

watch(effect, async(nextEffect) => {
  const version = ++renderVersion;
  disposeActiveRender();
  visible.value = false;
  containerRef.value?.replaceChildren();

  if(!nextEffect) {
    return;
  }

  const middlewareHelper = getMiddleware();
  activeMiddlewareHelper = middlewareHelper;
  const middleware = middlewareHelper.get();

  let element;
  try {
    element = await getRenderer()(nextEffect, middleware);
  } catch{
    if(activeMiddlewareHelper === middlewareHelper) {
      activeMiddlewareHelper = undefined;
    }
    middlewareHelper.destroy();
    return;
  }

  if(version !== renderVersion || !middleware() || !element || !containerRef.value) {
    middlewareHelper.destroy();
    return;
  }

  containerRef.value.replaceChildren(element);
  visible.value = true;
}, {immediate: true});

onBeforeUnmount(() => {
  renderVersion++;
  disposeActiveRender();
  containerRef.value?.replaceChildren();
});

defineExpose({
  getEffect,
  setEffect
});
</script>

<template lang="pug">
.btn-send-effect-container(
  ref="containerRef"
  :class="{'is-visible': visible}"
  aria-hidden="true"
)
</template>
