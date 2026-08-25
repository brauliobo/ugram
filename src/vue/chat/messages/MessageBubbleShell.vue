<script setup vapor>
import {ref} from 'vue';

const contentWrapper = ref();
const bubbleContent = ref();
const message = ref();
const service = ref();

function getElements() {
  return {
    bubbleContent: bubbleContent.value,
    contentWrapper: contentWrapper.value,
    message: message.value,
    service: service.value
  };
}

defineExpose({getElements});
</script>

<template lang="pug">
.bubble-content-wrapper(ref="contentWrapper")
  .bubble-content(ref="bubbleContent")
    .message.spoilers-container(ref="message")
    .service-msg.hide(ref="service")
</template>
