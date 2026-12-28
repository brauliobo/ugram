<script setup vapor>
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
  host.value?.replaceChildren();
  if(!props.docId || !host.value) return;
  if(props.renderer) {
    await props.renderer(host.value, props.docId, props.size);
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
  host.value.append(wrapped.container);
  try {
    await wrapped.loadPromise;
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
