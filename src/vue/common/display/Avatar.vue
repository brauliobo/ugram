<script setup>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import {createSessionAvatarController} from '@components/vueTabs/sessionAvatarController';

const props = defineProps({
  controllerFactory: {type: Function, required: false},
  deleted: {type: Boolean, default: false},
  fitContainer: {type: Boolean, default: false},
  meAsNotes: {type: Boolean, default: false},
  middleware: {type: [Function, Object], required: true},
  peerId: {type: [Number, Object], required: true},
  photoSize: {type: String, default: undefined},
  savedMessages: {type: Boolean, default: false},
  size: {type: Number, default: 54},
  withVideo: {type: Boolean, default: false}
});

const emit = defineEmits(['error']);
const el = ref(null);
const video = ref();
const resolvePhotoSize = (size) => props.photoSize || (size >= 96 ? 'photo_big' : 'photo_small');
const createController = props.controllerFactory || createSessionAvatarController;

const controller = createController({
  deleted: props.deleted,
  meAsNotes: props.meAsNotes,
  middleware: props.middleware,
  peerId: props.peerId,
  photoSize: resolvePhotoSize(props.size),
  savedMessages: props.savedMessages,
  size: props.size,
  withVideo: props.withVideo
});
const snapshot = ref(controller.getSnapshot());
let unsubscribe;

const rootClasses = computed(() => ({
  'avatar-relative': !!snapshot.value.imageUrl || !!snapshot.value.videoUrl,
  'has-avatar-media': !!snapshot.value.imageUrl || !!snapshot.value.videoUrl,
  'is-fit-container': props.fitContainer,
  'is-forum': snapshot.value.forum,
  'is-monoforum': snapshot.value.monoforum
}));

const rootStyle = computed(() => ({
  '--multiplier': String(54 / props.size),
  '--profile-avatar-size': `${props.size}px`,
  '--size': `${props.size}px`
}));

const iconContent = computed(() => snapshot.value.icon ? getIconContent(snapshot.value.icon) : '');

function handleImageError(event) {
  const error = new Error('Avatar image failed to render');
  controller.imageFailed?.(error);
  emit('error', error, event);
}

function handleVideoError(event) {
  const error = new Error('Avatar video failed to play');
  controller.videoFailed?.(error);
  emit('error', error, event);
}

function startVideo() {
  if(!video.value) return;
  if(snapshot.value.videoStartTs > 0) {
    const duration = Number.isFinite(video.value.duration) && video.value.duration > 0 ?
      video.value.duration :
      snapshot.value.videoStartTs;
    video.value.currentTime = Math.min(snapshot.value.videoStartTs, duration);
  }
  void video.value.play?.().catch(() => {});
}

onMounted(() => {
  unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  void controller.refresh();
});

watch(() => [
  props.deleted,
  props.peerId,
  props.size,
  props.photoSize,
  props.savedMessages,
  props.meAsNotes,
  props.withVideo
], ([deleted, peerId, size, _photoSize, savedMessages, meAsNotes, withVideo]) => {
  void controller.update?.({
    deleted,
    meAsNotes,
    peerId,
    photoSize: resolvePhotoSize(size),
    savedMessages,
    size,
    withVideo
  });
});

onBeforeUnmount(() => {
  unsubscribe?.();
  unsubscribe = undefined;
  controller.dispose();
});

defineExpose({
  el,
  get $el() {
    return el.value;
  },
  scrollIntoView: (...args) => el.value?.scrollIntoView?.(...args)
});
</script>

<template lang="pug">
div.ui-avatar.session-avatar.avatar.avatar-like.identity-circle.avatar-gradient(
  ref="el"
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
.ui-avatar {
  width: var(--size);
  height: var(--size);
  flex: 0 0 var(--size);
  margin: 0;
  overflow: hidden;
}

.ui-avatar.is-fit-container {
  width: 100%;
  height: 100%;
  max-width: var(--size);
  max-height: var(--size);
  flex: 0 0 auto;
}

.ui-avatar.avatar-relative {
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
