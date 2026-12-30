<script setup>
import Avatar from '@/vue/common/display/Avatar.vue';

const props = defineProps({
  controllerFactory: {type: Function, required: false},
  deleted: {type: Boolean, default: false},
  middleware: {type: [Function, Object], required: true},
  peerId: {type: [Number, Object], required: true},
  size: {type: Number, default: 136}
});
</script>

<template lang="pug">
Avatar.profile-avatar(
  :controller-factory="props.controllerFactory"
  :deleted="props.deleted"
  :middleware="props.middleware"
  :peer-id="props.peerId"
  :size="props.size"
  :with-video="true"
)
</template>
