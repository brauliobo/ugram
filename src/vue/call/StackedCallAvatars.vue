<script setup vapor>
import CallAvatar from '@/vue/call/CallAvatar.vue';

defineProps({
  middleware: {type: [Function, Object], required: true},
  peerIds: {type: Array, default: () => []},
  size: {type: Number, default: 36}
});
</script>

<template lang="pug">
.stacked-avatars.call-stacked-avatars(v-if="peerIds.length" :style="{'--avatar-size': `${size}px`}")
  CallAvatar(v-for="peerId in peerIds.slice(0, 3)" :key="peerId" :middleware="middleware" :peer-id="peerId" :size="size")
</template>

<style scoped>
.call-stacked-avatars {
  display: flex;
  align-items: center;
}

.call-stacked-avatars :deep(.call-avatar-native) {
  flex: 0 0 auto;
  border: 2px solid var(--surface-color);
}

.call-stacked-avatars :deep(.call-avatar-native + .call-avatar-native) {
  margin-inline-start: calc(var(--avatar-size) * -.32);
}
</style>
