<script setup vapor>
import {ref} from 'vue';

const props = defineProps({
  className: {type: String, default: 'reply'}
});

const container = ref();
const border = ref();
const content = ref();
const media = ref();
const title = ref();
const subtitle = ref();

function setMediaVisible(visible) {
  const isVisible = !!visible;
  container.value?.classList.toggle('is-media', isVisible);
  if(!media.value) {
    return;
  }
  if(isVisible) {
    content.value?.prepend(media.value);
  } else {
    media.value.remove();
  }
}

function setStoryExpired(expired) {
  if(expired) {
    container.value?.classList.add('is-expired-story');
  }
}

function getElements() {
  return {
    container: container.value,
    border: border.value,
    content: content.value,
    mediaEl: media.value,
    title: title.value,
    subtitle: subtitle.value
  };
}

defineExpose({
  getElements,
  setMediaVisible,
  setStoryExpired
});
</script>

<template lang="pug">
div(ref="container" :class="props.className")
  div(ref="border" :class="`${props.className}-border`")
  div(ref="content" :class="`${props.className}-content`")
    div(ref="media" :class="`${props.className}-media`")
    div(ref="title" :class="`${props.className}-title`" dir="auto")
    div(ref="subtitle" :class="`${props.className}-subtitle`" dir="auto")
</template>
