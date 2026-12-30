<script setup>
import AvatarPickerButton from '@/vue/common/display/AvatarPickerButton.vue';

defineProps({
  disabled: {type: Boolean, required: false},
  middleware: {type: [Function, Object], required: true},
  peerId: {type: Number, required: true},
  previewUrl: {type: String, required: false},
  uploadLabel: {type: String, required: true}
});
const emit = defineEmits(['pick']);
</script>

<template lang="pug">
AvatarPickerButton.edit-bot-avatar(
  :disabled="disabled"
  :label="uploadLabel"
  :middleware="middleware"
  :overlay="true"
  :peer-id="peerId"
  :preview-url="previewUrl"
  test-id="edit-bot-avatar"
  @click="emit('pick')"
)
</template>
