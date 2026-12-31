<script setup>
import {onBeforeUnmount, onMounted, shallowRef, watch} from 'vue';
import backend from '@backend';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';

const props = defineProps({
  controller: {type: Object, required: true},
  text: {type: Object, required: true}
});
const host = shallowRef();

function render() {
  if(!host.value) return;
  host.value.replaceChildren(wrapRichText(props.text.text, {
    entities: backend.model.entity.expandBlockquotes(props.text.entities),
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
