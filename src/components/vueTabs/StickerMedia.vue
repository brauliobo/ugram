<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch} from 'vue';
import {createStickerMediaController} from '@components/vueTabs/stickerMediaController';

const props = defineProps({
  autoplay: {type: Boolean, default: true},
  controllerFactory: {type: Function, required: false},
  document: {type: Object, required: false},
  group: {type: String, default: 'GENERAL-SETTINGS'},
  loop: {type: Boolean, default: true},
  manager: {type: Object, required: true},
  renderer: {type: Object, required: false},
  set: {type: Object, required: false},
  size: {type: Number, default: 36},
  textColor: {type: String, required: false}
});

const emit = defineEmits(['error']);
const lottieHost = ref();
const media = ref();
const controller = props.renderer || (props.controllerFactory || createStickerMediaController)({
  manager: props.manager,
  group: props.group,
  textColor: props.textColor,
  onError: (error) => emit('error', error)
});
const snapshot = shallowRef(controller.getSnapshot());
const unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);

async function load() {
  if(props.document)
    await controller.loadDocument(toRaw(props.document));
  else if(props.set)
    await controller.loadSet(toRaw(props.set));
}

async function mountLottie() {
  await nextTick();
  if(snapshot.value.kind === 'lottie' && lottieHost.value)
    await controller.mountLottie(lottieHost.value, props.size, props.autoplay, props.loop);
}

function mediaFailed() {
  const error = new Error('Sticker media failed to render');
  controller.mediaFailed(error);
}

watch(
  [
    () => props.document?.id ?? props.document,
    () => props.document?.w,
    () => props.document?.h,
    () => props.set?.id ?? props.set
  ],
  () => void load()
);
watch(
  [() => snapshot.value.kind, () => snapshot.value.animationData, () => props.size],
  () => void mountLottie()
);
watch([() => props.autoplay, () => props.loop], ([autoplay, loop]) => controller.setPlayback?.(autoplay, loop));
watch(() => props.textColor, (textColor) => controller.setTextColor?.(textColor));

onMounted(() => void load());
onBeforeUnmount(() => {
  unsubscribe();
  controller.dispose(media.value);
});
</script>

<template lang="pug">
.sticker-media(
  :aria-busy="snapshot.status === 'loading'"
  :data-media-state="snapshot.status"
  :style="{'--sticker-media-size': `${size}px`}"
)
  img.sticker-media__element(
    v-if="snapshot.kind === 'image'"
    ref="media"
    :src="snapshot.url"
    alt=""
    decoding="async"
    @error="mediaFailed"
  )
  video.sticker-media__element(
    v-else-if="snapshot.kind === 'video'"
    ref="media"
    :src="snapshot.url"
    :autoplay="autoplay"
    :loop="loop"
    disableremoteplayback
    muted
    playsinline
    preload="auto"
    @error="mediaFailed"
  )
  .sticker-media__element(v-else-if="snapshot.kind === 'lottie'" ref="lottieHost" aria-hidden="true")
  .sticker-media__placeholder(v-else aria-hidden="true")
</template>

<style scoped>
.sticker-media,
.sticker-media__element,
.sticker-media__placeholder {
  width: var(--sticker-media-size);
  height: var(--sticker-media-size);
}

.sticker-media {
  display: grid;
  place-items: center;
  flex: 0 0 var(--sticker-media-size);
}

.sticker-media__element {
  display: block;
  object-fit: contain;
}

.sticker-media__placeholder {
  border-radius: var(--ds-radius-md);
  background: var(--light-filled-secondary-text-color);
  opacity: var(--ds-opacity-faint);
}
</style>
