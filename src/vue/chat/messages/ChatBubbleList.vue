<script setup vapor>
import {ref} from 'vue';

const chatInner = ref();
const floatingSeparatorsContainer = ref();
const remover = ref();
const scrollableContainer = ref();
const props = defineProps({
  container: {
    type: HTMLElement,
    required: true
  }
});

function getElements() {
  return {
    container: props.container,
    chatInner: chatInner.value,
    floatingSeparatorsContainer: floatingSeparatorsContainer.value,
    remover: remover.value,
    scrollableContainer: scrollableContainer.value
  };
}

defineExpose({getElements});
</script>

<template lang="pug">
.bubbles-remover-container
  .bubbles-remover.bubbles-inner(ref="remover")
.bubbles-scrollable(ref="scrollableContainer")
  .bubbles-inner(ref="chatInner" role="log" aria-live="polite" aria-relevant="additions removals")
.bubbles-floating-separators-container(ref="floatingSeparatorsContainer")
</template>
