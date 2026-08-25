<script setup vapor>
import {computed} from 'vue';

const props = defineProps({ratio: {type: String, required: true}});
const dimensions = computed(() => {
  const [width, height] = props.ratio.split('x').map(Number);
  const scale = 18 / Math.max(width, height);
  return {
    height: Math.max(8, height * scale),
    width: Math.max(8, width * scale)
  };
});
</script>

<template lang="pug">
svg(width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true")
  rect(
    :x="12 - dimensions.width / 2"
    :y="12 - dimensions.height / 2"
    :width="dimensions.width"
    :height="dimensions.height"
    rx="2"
    stroke="currentColor"
    stroke-width="1.66"
  )
</template>
