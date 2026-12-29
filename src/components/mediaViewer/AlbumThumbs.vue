<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import wrapPhoto from '@components/wrappers/photo';
import wrapVideo from '@components/wrappers/video';
import {getMiddleware} from '@helpers/middleware';
import mediaSizes from '@helpers/mediaSizes';
import windowSize from '@helpers/windowSize';
import I18n from '@lib/langPack';

const props = defineProps({
  state: {type: Object, required: true},
  onSelect: {type: Function, required: true},
  desktopSizes: {type: Object, required: true},
  mobileSizes: {type: Object, required: true},
  computeLayout: {type: Function, required: true}
});

const isMobile = ref(mediaSizes.isMobile);
const onScreenChange = () => {
  isMobile.value = mediaSizes.isMobile;
};
mediaSizes.addEventListener('changeScreen', onScreenChange);

const sizes = computed(() => (isMobile.value ? props.mobileSizes : props.desktopSizes));

function getMediaAspect(media, size) {
  const {w, h} = media._ === 'document' && media.w && media.h ? media : (size || {});
  return w && h ? w / h : 1;
}

const thumbs = computed(() => {
  const {height, maxWidth} = sizes.value;
  return props.state.items.map((item) => {
    const size = choosePhotoSize(item.media, maxWidth, height);
    return {
      size,
      // * how wide the thumb is when it is current: its own shape, kept within the bounds
      fullWidth: Math.round(height * getMediaAspect(item.media, size))
    };
  });
});

const layout = computed(() => props.computeLayout(
  thumbs.value.map((thumb) => thumb.fullWidth),
  props.state.current,
  sizes.value
));

// * like tdesktop, only the thumbs that fit on the screen: an Instant View page can carry dozens
const visibleEntries = computed(() => {
  const {width, maxWidth, gap, gapCurrent} = sizes.value;
  const perSide = Math.max(1, Math.ceil((windowSize.width / 2 - maxWidth / 2 - gapCurrent) / (width + gap)));
  const current = props.state.current;
  const items = props.state.items;
  const currentThumbs = thumbs.value;
  const currentLayout = layout.value;
  const entries = [];

  for(let index = 0; index < items.length; ++index) {
    if(Math.abs(index - current) > perSide) {
      continue;
    }

    const item = items[index];
    // * an image sent as a file is drawn as a photo
    const isVideo = item.media._ === 'document' && (
      ['video', 'gif'].includes(item.media.type) ||
      !!item.media.mime_type?.startsWith('video/')
    );
    const isCurrent = index === current;
    entries.push({
      item,
      index,
      isCurrent,
      isVideo,
      size: currentThumbs[index]?.size,
      width: currentLayout.widths[index],
      left: currentLayout.lefts[index],
      ariaLabel: I18n.format(isVideo ? 'AttachVideo' : 'AttachPhoto', true) + ', ' +
        I18n.format('Of', true, [index + 1, items.length])
    });
  }

  return entries;
});

const stripAriaLabel = computed(() => I18n.format('AttachAlbum', true));

const mediaBindings = new Map();

function cleanupDisconnectedBindings() {
  for(const [el, binding] of mediaBindings) {
    if(!el.isConnected) {
      binding.middlewareHelper.destroy();
      mediaBindings.delete(el);
    }
  }
}

function bindThumbMedia(el, entry) {
  if(!el) {
    cleanupDisconnectedBindings();
    return;
  }

  const prev = mediaBindings.get(el);
  if(prev && prev.item === entry.item && prev.size === entry.size) {
    return;
  }
  if(prev) {
    prev.middlewareHelper.destroy();
    el.replaceChildren();
  }

  const middlewareHelper = getMiddleware();
  const middleware = middlewareHelper.get();
  mediaBindings.set(el, {item: entry.item, size: entry.size, middlewareHelper});

  if(entry.isVideo) {
    void wrapVideo({
      doc: entry.item.media,
      message: entry.item.message,
      boxWidth: 0,
      boxHeight: 0,
      onlyPreview: true,
      withoutPreloader: true,
      noPlayButton: true,
      photoSize: entry.size,
      container: el,
      middleware
    });
  } else {
    void wrapPhoto({
      photo: entry.item.media,
      message: entry.item.message,
      boxWidth: 0,
      boxHeight: 0,
      withoutPreloader: true,
      noBlur: true,
      size: entry.size,
      container: el,
      middleware
    });
  }
}

onBeforeUnmount(() => {
  mediaSizes.removeEventListener('changeScreen', onScreenChange);
  for(const binding of mediaBindings.values()) {
    binding.middlewareHelper.destroy();
  }
  mediaBindings.clear();
});

// * one native listener: a click on an image that reaches the viewer closes it
function onStripClick(e) {
  const button = e.target.closest('[data-index]');
  if(!button) {
    return;
  }

  const index = +button.dataset.index;
  if(index !== props.state.current) {
    props.onSelect(index);
  }
}
</script>

<template lang="pug">
.album-thumbs__strip(
  v-if="state.items.length > 1"
  :style="{height: `${sizes.box}px`, '--thumb-height': `${sizes.height}px`}"
  role="group"
  :aria-label="stripAriaLabel"
  @click.stop="onStripClick"
)
  .album-thumbs__track
    button.album-thumbs__thumb(
      v-for="entry in visibleEntries"
      :key="entry.index"
      type="button"
      :class="{'is-current': entry.isCurrent}"
      :style="{width: `${entry.width}px`, transform: `translateX(${entry.left}px)`}"
      :data-index="entry.index"
      :aria-current="entry.isCurrent ? 'true' : undefined"
      :aria-label="entry.ariaLabel"
    )
      .album-thumbs__media(:ref="(el) => bindThumbMedia(el, entry)")
</template>

<style scoped lang="scss">
@use '../../scss/mixins' as *;

.album-thumbs__strip {
  position: relative;
  width: 100%;
  overflow: hidden;
  direction: ltr;
  pointer-events: none;
}

.album-thumbs__track {
  position: absolute;
  left: var(--ds-pct-50);
  top: var(--ds-pct-50);
  height: var(--thumb-height);
  margin-top: calc(var(--thumb-height) / -2);
}

.album-thumbs__thumb {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  padding: 0;
  border: 0;
  border-radius: var(--ds-radius-xs);
  overflow: hidden;
  background-color: var(--ds-white-10);
  cursor: pointer;
  opacity: .6;
  pointer-events: var(--media-viewer-album-thumbs-events, auto);
  animation: thumb-appear var(--ds-duration-md) ease-out;

  :global(:where(.a11y)) & {
    visibility: var(--media-viewer-album-thumbs-visibility, inherit);
  }

  @include animation-level-global(2) {
    transition: transform var(--move-duration, var(--ds-duration-slower)) ease, width var(--move-duration, var(--ds-duration-slower)) ease, opacity var(--ds-duration-md) ease;
  }

  @include hover-global() {
    opacity: 1;
  }

  @include animation-level-global(0) {
    animation: none;
  }

  &.is-current {
    opacity: 1;
    cursor: default;
  }
}

.album-thumbs__media {
  position: absolute;
  inset: 0;

  :deep(img),
  :deep(canvas),
  :deep(video) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

@keyframes thumb-appear {
  from {
    opacity: 0;
  }
}
</style>
