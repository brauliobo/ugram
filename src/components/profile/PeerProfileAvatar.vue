<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import {createSessionAvatarController} from '@components/vueTabs/sessionAvatarController';

const props = defineProps({
  controllerFactory: {type: Function, required: false},
  deleted: {type: Boolean, default: false},
  middleware: {type: [Function, Object], required: true},
  peerId: {type: [Number, Object], required: true},
  size: {type: Number, default: 136}
});

const controller = (props.controllerFactory || createSessionAvatarController)({
  deleted: props.deleted,
  middleware: props.middleware,
  peerId: props.peerId,
  size: props.size,
  withVideo: true
});
const snapshot = ref(controller.getSnapshot());
const style = computed(() => ({'--profile-avatar-size': `${props.size}px`}));
let unsubscribe;

watch(() => props.deleted, (deleted) => {
  void controller.update?.({deleted});
});

onMounted(() => {
  unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  void controller.refresh();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  controller.dispose();
});
</script>

<template lang="pug">
.profile-avatar.session-avatar.avatar.avatar-like.identity-circle.avatar-gradient(
  :aria-label="snapshot.label"
  :class="{'avatar-relative': snapshot.imageUrl || snapshot.videoUrl}"
  :data-color="snapshot.color"
  :data-peer-id="peerId"
  :style="style"
  role="img"
)
  span.avatar-icon.identity-circle__content.tgico(v-if="snapshot.icon" aria-hidden="true") {{ getIconContent(snapshot.icon) }}
  span.avatar-abbreviation.identity-circle__content(v-else-if="!snapshot.hasPhoto" aria-hidden="true") {{ snapshot.initials }}
  img.identity-circle__fill(v-if="snapshot.imageUrl && !snapshot.imageError" :src="snapshot.imageUrl" alt="" decoding="async" @error="controller.imageFailed")
  video.identity-circle__fill(v-if="snapshot.videoUrl" :src="snapshot.videoUrl" autoplay loop muted playsinline preload="auto")
</template>

<style scoped>
.profile-avatar {
  width: var(--profile-avatar-size);
  height: var(--profile-avatar-size);
  flex: 0 0 var(--profile-avatar-size);
  overflow: hidden;
}

.profile-avatar.avatar-relative {
  position: relative;
}
</style>
