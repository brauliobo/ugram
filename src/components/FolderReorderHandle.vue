<script setup vapor>
const props = defineProps({
    label: {type: String, required: true},
    locked: {type: Boolean, default: false},
    active: {type: Boolean, default: false}
});
const emit = defineEmits(['keydown']);
</script>

<template lang="pug">
button.folder-reorder-handle(
  v-if="!locked"
  type="button"
  :aria-label="label"
  :aria-pressed="active"
  @click.stop.prevent
  @keydown="emit('keydown', $event)"
)
  span.folder-reorder-handle__grip(aria-hidden="true")
</template>
