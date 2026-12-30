<script setup>
import StackedAvatars from '@/vue/common/display/StackedAvatars.vue';

defineProps({
  controllerFactory: {type: Function, required: false},
  maxCount: {type: Number, default: 3},
  middleware: {type: [Function, Object], required: true},
  overlap: {type: [Number, String], default: 0.32},
  peerIds: {type: Array, default: () => []},
  size: {type: Number, default: 36}
});
</script>

<template lang="pug">
StackedAvatars.call-stacked-avatars(
  avatar-class="call-avatar-native"
  :controller-factory="controllerFactory"
  :fit-container="true"
  :max-count="maxCount"
  :middleware="middleware"
  :overlap="overlap"
  :peer-ids="peerIds"
  :size="size"
  :with-video="true"
)
</template>

<style scoped>
.call-stacked-avatars {
  --border-size: var(--ds-border-width-medium);
  align-items: center;
}
</style>
