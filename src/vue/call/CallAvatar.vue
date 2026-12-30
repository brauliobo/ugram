<script setup>
import Avatar from '@/vue/common/display/Avatar.vue';

const props = defineProps({
  controllerFactory: {type: Function, required: false},
  middleware: {type: [Function, Object], required: true},
  peerId: {type: Number, required: true},
  size: {type: Number, default: 136}
});
</script>

<template lang="pug">
Avatar.call-avatar-native(
  :controller-factory="props.controllerFactory"
  :fit-container="true"
  :middleware="props.middleware"
  :peer-id="props.peerId"
  :size="props.size"
  :with-video="true"
)
</template>
