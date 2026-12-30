<script setup>
import Avatar from '@/vue/common/display/Avatar.vue';

const props = defineProps({
  controllerFactory: {type: Function, required: false},
  meAsNotes: {type: Boolean, default: false},
  middleware: {type: [Function, Object], required: true},
  peerId: {type: Number, required: true},
  savedMessages: {type: Boolean, default: false},
  size: {type: Number, required: true},
  withVideo: {type: Boolean, default: false}
});

const emit = defineEmits(['error']);
</script>

<template lang="pug">
Avatar(
  :controller-factory="props.controllerFactory"
  :me-as-notes="props.meAsNotes"
  :middleware="props.middleware"
  :peer-id="props.peerId"
  :saved-messages="props.savedMessages"
  :size="props.size"
  :with-video="props.withVideo"
  @error="(error, event) => emit('error', error, event)"
)
</template>
