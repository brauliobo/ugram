<script setup>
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
let pendingMiddlewareHelper;
let renderVersion = 0;
let defaultRenderer;

function disposePendingRender() {
  pendingMiddlewareHelper?.destroy();
  pendingMiddlewareHelper = undefined;
}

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

watch(
  [() => effect.value?.id ?? effect.value, containerRef],
  async() => {
    const version = ++renderVersion;
    const nextEffect = effect.value;
    disposePendingRender();

    if(!nextEffect) {
      disposeActiveRender();
      visible.value = false;
      containerRef.value?.replaceChildren();
      return;
    }

    if(!containerRef.value) {
      return;
    }

    const middlewareHelper = getMiddleware();
    pendingMiddlewareHelper = middlewareHelper;
    const middleware = middlewareHelper.get();

    let element;
    try {
      element = await getRenderer()(nextEffect, middleware);
    } catch{
      if(pendingMiddlewareHelper === middlewareHelper) {
        pendingMiddlewareHelper = undefined;
      }
      middlewareHelper.destroy();
      return;
    }

    if(version !== renderVersion || !middleware() || !containerRef.value) {
      if(pendingMiddlewareHelper === middlewareHelper) {
        pendingMiddlewareHelper = undefined;
      }
      middlewareHelper.destroy();
      return;
    }

    pendingMiddlewareHelper = undefined;
    if(!element) {
      middlewareHelper.destroy();
      disposeActiveRender();
      visible.value = false;
      containerRef.value.replaceChildren();
      return;
    }

    const previousMiddlewareHelper = activeMiddlewareHelper;
    activeMiddlewareHelper = middlewareHelper;
    containerRef.value.replaceChildren(element);
    visible.value = true;
    previousMiddlewareHelper?.destroy();
  },
  {immediate: true}
);

onBeforeUnmount(() => {
  renderVersion++;
  disposePendingRender();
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
