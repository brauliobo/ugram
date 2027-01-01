<script setup>
import {getIconContent} from '@components/icon';

defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  state: {type: Object, required: true}
});
</script>

<template lang="pug">
.media-editor__topbar
  button.btn-icon.media-editor__topbar-cancel(
    type="button"
    :aria-label="labels.cancel"
    @click="controller.cancel"
  )
    span.tgico(aria-hidden="true") {{ getIconContent('cross') }}
  .media-editor__topbar-title {{ labels.title }}
  .media-editor__topbar-history-controls
    button.btn-icon(
      type="button"
      :disabled="!state.canUndo"
      :aria-label="labels.undo"
      @click="controller.undo"
    )
      span.tgico(aria-hidden="true") {{ getIconContent('undo') }}
    button.btn-icon(
      type="button"
      :disabled="!state.canRedo"
      :aria-label="labels.redo"
      @click="controller.redo"
    )
      span.tgico(aria-hidden="true") {{ getIconContent('redo') }}
  button.media-editor__topbar-done(
    type="button"
    :class="{'media-editor__topbar-done--disabled': !state.canFinish || state.finishing}"
    :disabled="!state.canFinish || state.finishing"
    :aria-busy="state.finishing ? 'true' : 'false'"
    @click="controller.done"
  ) {{ labels.done }}
</template>
