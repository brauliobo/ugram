<script setup>
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';

defineProps({
  label: {type: String, required: true},
  testId: {type: String, default: undefined}
});

const emit = defineEmits(['click']);
</script>

<template lang="pug">
Button.edit-modal-close(
  variant="subtle"
  size="sm"
  icon-only
  :aria-label="label"
  :test-id="testId"
  @click="emit('click', $event)"
)
  Icon.edit-modal-close-icon-desktop(name="close" size="lg")
  Icon.edit-modal-close-icon-mobile(name="left" size="lg")
</template>
