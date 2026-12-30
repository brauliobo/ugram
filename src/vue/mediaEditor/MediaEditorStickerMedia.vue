<script setup>
import {nextTick, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch} from 'vue';
import {createStickerMediaController} from '@components/vueTabs/stickerMediaController';

const props = defineProps({
  autoplay: {type: Boolean, default: true},
  document: {type: Object, default: undefined},
  manager: {type: Object, required: true},
  set: {type: Object, default: undefined},
  size: {type: Number, default: 72}
});
const emit = defineEmits(['source']);
const lottieHost = useTemplateRef('lottieHost');
const media = useTemplateRef('media');
const controller = createStickerMediaController({
  group: 'MEDIA-EDITOR',
  manager: props.manager
});
const snapshot = shallowRef(controller.getSnapshot());
const unsubscribe = controller.subscribe(next => snapshot.value = next);

async function load() {
  if(props.document) await controller.loadDocument(props.document);
  else if(props.set) await controller.loadSet(props.set);
}

async function exposeSource() {
  await nextTick();
  if(snapshot.value.kind === 'lottie' && lottieHost.value) {
    await controller.mountLottie(lottieHost.value, props.size, props.autoplay, true);
    emit('source', lottieHost.value.lastElementChild);
  } else emit('source', media.value);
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
  () => void exposeSource()
);
onMounted(() => void load());
onBeforeUnmount(() => {
  emit('source', undefined);
  unsubscribe();
  controller.dispose(media.value);
});
</script>

<template lang="pug">
.media-editor__sticker-media(:aria-busy="snapshot.status === 'loading'" :data-state="snapshot.status")
  img.media-editor__sticker-media-element(
    v-if="snapshot.kind === 'image'"
    ref="media"
    :src="snapshot.url"
    alt=""
    decoding="async"
    @load="exposeSource"
    @error="controller.mediaFailed(new Error('Sticker image failed to render'))"
  )
  video.media-editor__sticker-media-element(
    v-else-if="snapshot.kind === 'video'"
    ref="media"
    :src="snapshot.url"
    :autoplay="autoplay"
    loop
    muted
    playsinline
    preload="auto"
    @loadeddata="exposeSource"
    @error="controller.mediaFailed(new Error('Sticker video failed to render'))"
  )
  .media-editor__sticker-media-element(v-else-if="snapshot.kind === 'lottie'" ref="lottieHost" aria-hidden="true")
  .media-editor__sticker-media-placeholder(v-else aria-hidden="true")
</template>
