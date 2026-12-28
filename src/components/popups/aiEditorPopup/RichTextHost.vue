<script setup vapor>
import {onBeforeUnmount, onMounted, shallowRef, watch} from 'vue';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';

const props = defineProps({
  controller: {type: Object, required: true},
  text: {type: Object, required: true}
});
const host = shallowRef();

function processEntities(entities = []) {
  return entities.map((entity) => entity._ === 'messageEntityBlockquote' ? {
    ...entity,
    pFlags: {...entity.pFlags, collapsed: undefined}
  } : entity);
}

function render() {
  if(!host.value) return;
  host.value.replaceChildren(wrapRichText(props.text.text, {
    entities: processEntities(props.text.entities),
    middleware: props.controller.middleware,
    textColor: 'primary-text-color'
  }));
}

onMounted(render);
watch(() => props.text, render, {deep: true});
onBeforeUnmount(() => host.value?.replaceChildren());
</script>

<template lang="pug">
.ai-editor-rich-text(ref="host" dir="auto")
</template>
