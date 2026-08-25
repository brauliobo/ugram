<script setup>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {wrapEmojiTextWithEntities} from '@lib/richTextProcessor/wrapEmojiText';

const props = defineProps({
  value: {type: Object, required: true}
});
const host = ref();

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
