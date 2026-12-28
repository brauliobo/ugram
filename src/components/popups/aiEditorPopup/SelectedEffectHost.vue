<script setup vapor>
import {onBeforeUnmount, shallowRef, watch} from 'vue';
import {getMiddleware} from '@helpers/middleware';

const props = defineProps({
  controller: {type: Object, required: true},
  effect: {default: undefined},
  renderer: {type: Function, default: undefined}
});
const host = shallowRef();
let activeRender;
let defaultRendererPromise;

function disposeActiveRender() {
  activeRender?.middlewareHelper.destroy();
  activeRender = undefined;
}

async function getRenderer() {
  if(props.renderer) return props.renderer;
  defaultRendererPromise ||= import('@components/chat/composerSelectedEffect')
  .then(({default: createRenderer}) => createRenderer());
  return defaultRendererPromise;
}

watch(() => props.effect, async(effect) => {
  disposeActiveRender();
  host.value?.replaceChildren();
  host.value?.classList.remove('is-visible');
  if(!effect || !host.value) return;

  const middlewareHelper = getMiddleware();
  const render = {effect, middlewareHelper};
  activeRender = render;
  let element;
  try {
    const renderer = await getRenderer();
    element = await renderer(effect, middlewareHelper.get(), props.controller.managers);
  } catch(error) {
    if(activeRender === render) activeRender = undefined;
    middlewareHelper.destroy();
    throw error;
  }
  if(activeRender !== render || !element) {
    middlewareHelper.destroy();
    return;
  }
  host.value.replaceChildren(element);
  host.value.classList.add('is-visible');
}, {immediate: true});

onBeforeUnmount(() => {
  disposeActiveRender();
  host.value?.replaceChildren();
});
</script>

<template lang="pug">
.btn-send-effect-container(ref="host" aria-hidden="true")
</template>
