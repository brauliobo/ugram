<script setup>
import {ref} from 'vue';

const container = ref();
const chatInner = ref();
const floatingSeparatorsContainer = ref();
const remover = ref();
const scrollableContainer = ref();

function getElements() {
  return {
    container: container.value,
    chatInner: chatInner.value,
    floatingSeparatorsContainer: floatingSeparatorsContainer.value,
    remover: remover.value,
    scrollableContainer: scrollableContainer.value
  };
}

defineExpose({getElements});
</script>

<template lang="pug">
.bubbles.scrolled-down(ref="container" data-testid="chat-bubble-list")
  .bubbles-remover-container
    .bubbles-remover.bubbles-inner(ref="remover")
  .bubbles-scrollable(ref="scrollableContainer")
    .bubbles-inner(ref="chatInner" role="log" aria-live="polite" aria-relevant="additions removals")
  .bubbles-floating-separators-container(ref="floatingSeparatorsContainer")
</template>
