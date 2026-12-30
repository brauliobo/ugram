<script setup>
import StackedAvatars from '@/vue/common/display/StackedAvatars.vue';

defineProps({
  avatarSize: {type: Number, required: true},
  controllerFactory: {type: Function, required: false},
  lazyLoadQueue: Object,
  maxCount: {type: Number, default: 3},
  middleware: {type: [Function, Object], required: false},
  overlap: {type: [Number, String], default: undefined},
  peerIds: {type: Array, default: () => []}
});
</script>

<template lang="pug">
span.stacked-avatars-host(aria-hidden="true")
  StackedAvatars(
    :controller-factory="controllerFactory"
    :max-count="maxCount"
    :middleware="middleware"
    :overlap="overlap"
    :peer-ids="peerIds"
    :reverse="true"
    :size="avatarSize"
  )
</template>

<style scoped>
.stacked-avatars-host {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
</style>
