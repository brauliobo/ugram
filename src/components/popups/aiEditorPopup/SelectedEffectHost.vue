<script setup>
import {onBeforeUnmount, shallowRef, watch} from 'vue';
import {getMiddleware} from '@helpers/middleware';

const props = defineProps({
  controller: {type: Object, required: true},
  effect: {default: undefined},
  renderer: {type: Function, default: undefined}
});
const host = shallowRef();
let activeMiddlewareHelper;
let pendingMiddlewareHelper;
let renderVersion = 0;
let defaultRendererPromise;

function disposePendingRender() {
  pendingMiddlewareHelper?.destroy();
  pendingMiddlewareHelper = undefined;
}

function disposeActiveRender() {
  activeMiddlewareHelper?.destroy();
  activeMiddlewareHelper = undefined;
}

async function getRenderer() {
  if(props.renderer) return props.renderer;
  defaultRendererPromise ||= import('@components/chat/composerSelectedEffect')
  .then(({default: createRenderer}) => createRenderer());
  return defaultRendererPromise;
}

watch(
  [() => props.effect?.id ?? props.effect, host],
  async() => {
    const version = ++renderVersion;
    const effect = props.effect;
    disposePendingRender();

    if(!effect) {
      disposeActiveRender();
      host.value?.replaceChildren();
      host.value?.classList.remove('is-visible');
      return;
    }
    if(!host.value) return;

    const middlewareHelper = getMiddleware();
    pendingMiddlewareHelper = middlewareHelper;
    const middleware = middlewareHelper.get();
    let element;
    try {
      const renderer = await getRenderer();
      element = await renderer(effect, middleware, props.controller.managers);
    } catch(error) {
      if(pendingMiddlewareHelper === middlewareHelper) {
        pendingMiddlewareHelper = undefined;
      }
      middlewareHelper.destroy();
      throw error;
    }
    if(version !== renderVersion || !middleware() || !host.value) {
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
      host.value.replaceChildren();
      host.value.classList.remove('is-visible');
      return;
    }
    const previousMiddlewareHelper = activeMiddlewareHelper;
    activeMiddlewareHelper = middlewareHelper;
    host.value.replaceChildren(element);
    host.value.classList.add('is-visible');
    previousMiddlewareHelper?.destroy();
  },
  {immediate: true}
);

onBeforeUnmount(() => {
  renderVersion++;
  disposePendingRender();
  disposeActiveRender();
  host.value?.replaceChildren();
});
</script>

<template lang="pug">
.btn-send-effect-container(ref="host" aria-hidden="true")
</template>
