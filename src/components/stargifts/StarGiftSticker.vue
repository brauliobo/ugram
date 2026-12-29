<script setup>
import {computed, onBeforeUnmount, onMounted, ref, toRaw, watch} from 'vue';
import {getIconContent} from '@components/icon';
import wrapSticker from '@components/wrappers/sticker';
import StarGiftBackdrop from '@components/stargifts/StarGiftBackdrop.vue';
import lottieLoader from '@lib/lottie/lottieLoader';
import {getMiddleware} from '@helpers/middleware';

const props = defineProps({
  class: {type: String, default: undefined},
  doc: {type: Object, default: undefined},
  fallbackIcon: {type: String, default: 'gift'},
  gift: {type: Object, default: undefined},
  loop: {type: Boolean, default: true},
  lottieName: {type: String, default: undefined},
  play: {type: Boolean, default: true},
  showBackdrop: {type: Boolean, default: false},
  size: {type: Number, default: 96}
});

const stickerHost = ref();
const rendered = ref(false);
let activeMiddlewareHelper;
let pendingMiddlewareHelper;
let activeLottie;
let renderSeq = 0;

const resolvedDoc = computed(() => (
  props.doc ||
  props.gift?.sticker ||
  props.gift?.collectibleAttributes?.model?.document ||
  props.gift?.raw?.sticker
));

const backdropAttr = computed(() => (
  props.showBackdrop ? props.gift?.collectibleAttributes?.backdrop : undefined
));

const patternDoc = computed(() => (
  props.showBackdrop ? props.gift?.collectibleAttributes?.pattern?.document : undefined
));

const fallbackGlyph = computed(() => getIconContent(props.fallbackIcon || 'gift'));

function disposePendingMedia() {
  pendingMiddlewareHelper?.destroy();
  pendingMiddlewareHelper = undefined;
}

function disposeActiveMedia() {
  activeLottie?.remove?.();
  activeLottie = undefined;
  activeMiddlewareHelper?.destroy();
  activeMiddlewareHelper = undefined;
}

function clearMedia() {
  renderSeq++;
  disposePendingMedia();
  disposeActiveMedia();
  stickerHost.value?.replaceChildren();
  rendered.value = false;
}

async function renderMedia() {
  const host = stickerHost.value;
  if(!host) return;
  const seq = ++renderSeq;
  disposePendingMedia();
  const doc = resolvedDoc.value;

  if(!doc && !props.lottieName) {
    disposeActiveMedia();
    host.replaceChildren();
    rendered.value = false;
    return;
  }

  const nextMiddlewareHelper = getMiddleware();
  pendingMiddlewareHelper = nextMiddlewareHelper;
  const middleware = nextMiddlewareHelper.get();
  const stage = document.createElement('span');
  stage.className = 'stargift-sticker-stage';

  if(doc) {
    try {
      const result = await wrapSticker({
        doc: toRaw(doc),
        div: stage,
        middleware,
        width: props.size,
        height: props.size,
        play: props.play,
        loop: props.loop,
        withoutPreloader: true
      });
      if(result?.render) {
        await result.render;
      }
      if(seq !== renderSeq || !middleware() || !stickerHost.value) {
        if(pendingMiddlewareHelper === nextMiddlewareHelper) {
          pendingMiddlewareHelper = undefined;
        }
        nextMiddlewareHelper.destroy();
        return;
      }
      pendingMiddlewareHelper = undefined;
      const previousLottie = activeLottie;
      const previousMiddlewareHelper = activeMiddlewareHelper;
      activeLottie = undefined;
      activeMiddlewareHelper = nextMiddlewareHelper;
      stickerHost.value.replaceChildren(stage);
      rendered.value = true;
      previousLottie?.remove?.();
      previousMiddlewareHelper?.destroy();
    } catch{
      if(pendingMiddlewareHelper === nextMiddlewareHelper) {
        pendingMiddlewareHelper = undefined;
      }
      nextMiddlewareHelper.destroy();
      if(seq === renderSeq) {
        disposeActiveMedia();
        stickerHost.value?.replaceChildren();
        rendered.value = false;
      }
    }
    return;
  }

  try {
    const animation = await lottieLoader.loadAnimationAsAsset({
      container: stage,
      loop: props.loop,
      autoplay: props.play,
      width: props.size,
      height: props.size,
      middleware
    }, props.lottieName);
    if(seq !== renderSeq || !middleware() || !stickerHost.value) {
      if(pendingMiddlewareHelper === nextMiddlewareHelper) {
        pendingMiddlewareHelper = undefined;
      }
      animation?.remove?.();
      nextMiddlewareHelper.destroy();
      return;
    }
    pendingMiddlewareHelper = undefined;
    const previousLottie = activeLottie;
    const previousMiddlewareHelper = activeMiddlewareHelper;
    activeLottie = animation;
    activeMiddlewareHelper = nextMiddlewareHelper;
    stickerHost.value.replaceChildren(stage);
    rendered.value = true;
    previousLottie?.remove?.();
    previousMiddlewareHelper?.destroy();
  } catch{
    if(pendingMiddlewareHelper === nextMiddlewareHelper) {
      pendingMiddlewareHelper = undefined;
    }
    nextMiddlewareHelper.destroy();
    if(seq === renderSeq) {
      disposeActiveMedia();
      stickerHost.value?.replaceChildren();
      rendered.value = false;
    }
  }
}

onMounted(() => {
  void renderMedia();
});

watch(
  [
    () => resolvedDoc.value?.id ?? resolvedDoc.value,
    () => props.lottieName,
    () => props.size,
    () => props.play,
    () => props.loop
  ],
  () => {
    void renderMedia();
  }
);

onBeforeUnmount(() => {
  clearMedia();
});
</script>

<template lang="pug">
.stargift-sticker-preview(
  :class="[props.class, {'has-backdrop': !!backdropAttr}]"
  data-testid="stargift-sticker-preview"
)
  StarGiftBackdrop.stargift-sticker-backdrop(
    v-if="backdropAttr"
    :backdrop="backdropAttr"
    :pattern-emoji="patternDoc"
    :small="true"
  )
  span.stargift-sticker-host(ref="stickerHost")
  span.tgico.stargift-sticker-fallback(v-if="!rendered" aria-hidden="true") {{ fallbackGlyph }}
</template>

<style scoped>
.stargift-sticker-preview {
  position: relative;
  display: inline-grid;
  place-items: center;
  width: var(--ds-size-96);
  height: var(--ds-size-96);
  border-radius: var(--ds-radius-xl);
  overflow: hidden;
  flex-shrink: 0;
}

.stargift-sticker-backdrop {
  position: absolute;
  inset: 0;
}

.stargift-sticker-host {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;

  :deep(.stargift-sticker-stage) {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
  }
}

.stargift-sticker-fallback {
  position: absolute;
  z-index: 1;
  font-size: var(--ds-text-5xl);
  color: var(--primary-color);
}
</style>
