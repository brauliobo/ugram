<script setup>
defineProps({
  active: {type: Boolean, default: false},
  disabled: {type: Boolean, default: false},
  label: {type: String, required: true}
});
const emit = defineEmits(['click']);
</script>

<template lang="pug">
button.media-editor__large-button(
  type="button"
  :class="{'media-editor__large-button--active': active, 'media-editor__large-button--disabled': disabled}"
  :disabled="disabled"
  :aria-label="label"
  :aria-pressed="active ? 'true' : 'false'"
  @click="emit('click')"
)
  slot
</template>
