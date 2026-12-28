<script setup vapor>
import {onBeforeUnmount, onMounted, shallowRef, watch} from 'vue';
import {wrapEmojiTextWithEntities} from '@lib/richTextProcessor/wrapEmojiText';

const props = defineProps({
  value: {type: Object, required: true}
});
const host = shallowRef();

function render() {
  host.value?.replaceChildren(wrapEmojiTextWithEntities(props.value));
}

onMounted(render);
watch(() => props.value, render);
onBeforeUnmount(() => host.value?.replaceChildren());
</script>

<template lang="pug">
span(ref="host")
</template>
