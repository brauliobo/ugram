<script setup vapor>
import {onBeforeUnmount, onMounted, useTemplateRef} from 'vue';

const props = defineProps({
  active: {type: Boolean, default: false},
  controller: {type: Object, required: true},
  label: {type: String, required: true},
  set: {type: Object, required: true}
});
const element = useTemplateRef('element');
let unbind;
onMounted(() => unbind = props.controller.bindThumb(element.value, props.set));
onBeforeUnmount(() => unbind?.());
</script>

<template lang="pug">
button.media-editor__stickers-set-thumb(
  ref="element"
  type="button"
  :aria-label="label"
  :aria-pressed="active ? 'true' : 'false'"
  :class="{'media-editor__stickers-set-thumb--active': active}"
  @click="controller.selectSet(set.id)"
)
</template>
