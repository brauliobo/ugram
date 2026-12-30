<script setup>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import {createSessionAvatarController} from '@components/vueTabs/sessionAvatarController';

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
const video = ref();
const createController = props.controllerFactory || createSessionAvatarController;
const controller = createController({
  meAsNotes: props.meAsNotes,
  middleware: props.middleware,
  peerId: props.peerId,
  savedMessages: props.savedMessages,
  size: props.size,
  withVideo: props.withVideo
});
const snapshot = ref(controller.getSnapshot());
let unsubscribe;

const rootClasses = computed(() => ({
  'avatar-relative': !!snapshot.value.imageUrl || !!snapshot.value.videoUrl,
  'has-avatar-media': !!snapshot.value.imageUrl || !!snapshot.value.videoUrl,
  'is-forum': snapshot.value.forum,
  'is-monoforum': snapshot.value.monoforum
}));
const rootStyle = computed(() => ({
  '--multiplier': String(54 / props.size),
  '--size': `${props.size}px`
}));
const iconContent = computed(() => snapshot.value.icon ? getIconContent(snapshot.value.icon) : '');

function handleImageError(event) {
  const error = new Error('Avatar image failed to render');
  controller.imageFailed(error);
  emit('error', error, event);
}

function handleVideoError(event) {
  const error = new Error('Avatar video failed to play');
  controller.videoFailed(error);
  emit('error', error, event);
}

function startVideo() {
  if(!video.value)
    return;
  if(snapshot.value.videoStartTs > 0)
    video.value.currentTime = Math.min(snapshot.value.videoStartTs, video.value.duration || snapshot.value.videoStartTs);
  void video.value.play().catch(() => {});
}

onMounted(() => {
  unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  void controller.refresh();
});

watch([
  () => props.peerId,
  () => props.size,
  () => props.savedMessages,
  () => props.meAsNotes,
  () => props.withVideo
], () => {
  void controller.update({
    meAsNotes: props.meAsNotes,
    peerId: props.peerId,
    savedMessages: props.savedMessages,
    size: props.size,
    withVideo: props.withVideo
  });
});

onBeforeUnmount(() => {
  unsubscribe?.();
  unsubscribe = undefined;
  controller.dispose();
});
</script>

<template lang="pug">
div.session-avatar.avatar.avatar-like.identity-circle.avatar-gradient(
  :aria-busy="snapshot.loading"
  :aria-label="snapshot.label"
  :class="[rootClasses, `avatar-${size}`]"
  :data-color="snapshot.color"
  :data-peer-id="peerId"
  :data-photo-state="snapshot.error ? 'error' : snapshot.hasPhoto ? 'image' : 'fallback'"
  :style="rootStyle"
  role="img"
)
  span.avatar-icon.identity-circle__content.tgico(
    v-if="snapshot.icon"
    :class="`avatar-icon-${snapshot.icon}`"
    aria-hidden="true"
  ) {{ iconContent }}
  span.avatar-abbreviation.identity-circle__content(v-else-if="!snapshot.hasPhoto" aria-hidden="true") {{ snapshot.initials }}
  img.avatar-photo.identity-circle__fill(
    v-if="snapshot.imageUrl && !snapshot.imageError"
    :src="snapshot.imageUrl"
    alt=""
    decoding="async"
    @error="handleImageError"
  )
  video.avatar-photo.avatar-video.identity-circle__fill(
    v-if="snapshot.videoUrl"
    ref="video"
    :src="snapshot.videoUrl"
    autoplay
    disableremoteplayback
    loop
    muted
    playsinline
    preload="auto"
    @canplay="startVideo"
    @error="handleVideoError"
    @loadedmetadata="startVideo"
  )
  span.avatar-star.tgico.star(v-if="snapshot.subscribed" aria-hidden="true") {{ getIconContent('star') }}
</template>

<style scoped>
.session-avatar {
  flex: 0 0 var(--size);
  overflow: hidden;
}

.session-avatar.avatar-relative {
  position: relative;
}

.avatar-video {
  z-index: 1;
}

.avatar-star {
  display: grid;
  place-items: center;
  border-radius: var(--ds-radius-round);
  background: var(--primary-color);
  color: var(--ds-color-white);
  font-size: calc(var(--size) * .24);
  line-height: var(--ds-leading-none);
}
</style>
