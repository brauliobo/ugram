<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import {createSessionAvatarController} from '@components/vueTabs/sessionAvatarController';

const props = defineProps({
  controllerFactory: {type: Function, required: false},
  middleware: {type: [Function, Object], required: true},
  peerId: {type: Number, required: true},
  size: {type: Number, default: 136}
});
const controller = (props.controllerFactory || createSessionAvatarController)({
  middleware: props.middleware,
  peerId: props.peerId,
  size: props.size,
  withVideo: true
});
const snapshot = ref(controller.getSnapshot());
let unsubscribe;
const style = computed(() => ({'--size': `${props.size}px`}));

onMounted(() => {
  unsubscribe = controller.subscribe((next) => snapshot.value = next);
  void controller.refresh();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  controller.dispose();
});
</script>

<template lang="pug">
.call-avatar-native.avatar.avatar-like.identity-circle.avatar-gradient(
  :aria-label="snapshot.label"
  :data-color="snapshot.color"
  :style="style"
  role="img"
)
  span.avatar-icon.identity-circle__content.tgico(v-if="snapshot.icon" aria-hidden="true") {{ getIconContent(snapshot.icon) }}
  span.avatar-abbreviation.identity-circle__content(v-else-if="!snapshot.hasPhoto" aria-hidden="true") {{ snapshot.initials }}
  img.identity-circle__fill(v-if="snapshot.imageUrl && !snapshot.imageError" :src="snapshot.imageUrl" alt="" @error="controller.imageFailed")
  video.identity-circle__fill(v-if="snapshot.videoUrl" :src="snapshot.videoUrl" autoplay loop muted playsinline)
</template>

<style scoped>
.call-avatar-native {
  width: var(--size);
  height: var(--size);
  overflow: hidden;
}
</style>
