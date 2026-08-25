<script setup vapor>
defineProps({
  controller: {type: Object, required: true},
  label: {type: String, required: true},
  state: {type: Object, required: true}
});
</script>

<template lang="pug">
button.media-editor__finish-button(
  type="button"
  :class="{'media-editor__finish-button--hidden': !state.canFinish}"
  :disabled="!state.canFinish || state.finishing"
  :aria-label="label"
  :aria-busy="state.finishing ? 'true' : 'false'"
  @click="controller.done"
)
  svg(width="18" height="16" viewBox="0 0 18 16" fill="none" aria-hidden="true")
    path(d="M2 9L6.5 14L16 2" stroke="white" stroke-width="2.66" stroke-linecap="round" stroke-linejoin="round")
</template>
