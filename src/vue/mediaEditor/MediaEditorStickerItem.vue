<script setup vapor>
import {onBeforeUnmount, onMounted, useTemplateRef} from 'vue';

const props = defineProps({
  controller: {type: Object, required: true},
  label: {type: String, required: true},
  sticker: {type: Object, required: true}
});
const element = useTemplateRef('element');
let unbind;
onMounted(() => unbind = props.controller.bindSticker(element.value, props.sticker));
onBeforeUnmount(() => unbind?.());
</script>

<template lang="pug">
button.media-editor__stickers-grid-item(
  ref="element"
  type="button"
  :aria-label="label"
  @click="controller.add(sticker)"
)
</template>
