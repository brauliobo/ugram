<script setup>
import {onBeforeUnmount, onMounted, shallowRef, watch} from 'vue';
import {wrapAdaptiveCustomEmoji} from '@components/wrappers/customEmojiSimple';

const props = defineProps({
  controller: {type: Object, required: true},
  docId: {required: true},
  renderer: {type: Function, default: undefined},
  size: {type: Number, default: 42}
});
const emit = defineEmits(['fail']);
const host = shallowRef();
let generation = 0;

async function render() {
  const current = ++generation;
  if(!host.value) return;
  if(!props.docId) {
    host.value.replaceChildren();
    return;
  }
  if(props.renderer) {
    const stage = document.createElement('div');
    try {
      await props.renderer(stage, props.docId, props.size);
    } catch(_) {
      if(current === generation) emit('fail');
      return;
    }
    if(current !== generation || !host.value) return;
    host.value.replaceChildren(...stage.childNodes);
    return;
  }
  const wrapped = wrapAdaptiveCustomEmoji({
    docId: props.docId,
    size: props.size,
    wrapOptions: {
      managers: props.controller.managers,
      middleware: props.controller.middleware,
      textColor: 'primary-text-color'
    }
  });
  try {
    await wrapped.loadPromise;
    if(current !== generation || !host.value) return;
    host.value.replaceChildren(wrapped.container);
  } catch(_) {
    if(current === generation) emit('fail');
  }
}

onMounted(render);
watch(() => props.docId, render);
onBeforeUnmount(() => {
  generation++;
  host.value?.replaceChildren();
});
</script>

<template lang="pug">
.ai-editor-custom-emoji(ref="host" aria-hidden="true")
</template>
