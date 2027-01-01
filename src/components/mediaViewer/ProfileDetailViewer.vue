<script setup>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import wrapSticker from '@components/wrappers/sticker';
import {getMiddleware} from '@helpers/middleware';
import backend from '@backend';

const props = defineProps({
  controller: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref(props.controller.getSnapshot());
const giftStickerHost = ref();
const giftStickerFailed = ref(false);
let activeStickerMiddleware;
let pendingStickerMiddleware;
let giftStickerSeq = 0;
let unsubscribe;

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function close() {
  props.controller.close();
}

function onKeydown(event) {
  props.controller.handleKeydown(event);
}

function previous() {
  props.controller.move(-1);
}

function next() {
  props.controller.move(1);
}

function zoomIn() {
  props.controller.zoomIn?.();
}

function zoomOut() {
  props.controller.zoomOut?.();
}

function resetZoom() {
  props.controller.resetZoom?.();
}

function toggleZoom() {
  props.controller.toggleZoom?.();
}

function onMediaWheel(event) {
  props.controller.handleWheel?.(event);
}

function rotatePhoto() {
  props.controller.rotate?.();
}

function setAsMainPhoto() {
  void props.controller.setAsMainPhoto?.();
}

function downloadPhoto() {
  void props.controller.download?.();
}

function deletePhoto() {
  void props.controller.deleteCurrentPhoto?.();
}

function giftValue(key) {
  return snapshot.value.giftDetails?.[key] || '';
}

function hasGiftValue(key) {
  return Boolean(giftValue(key));
}

function giftBackdropStyle() {
  return snapshot.value.giftDetails?.backdropStyle;
}

function isRenderableStickerDocument(doc) {
  return Boolean(doc && Array.isArray(doc.attributes) && (backend.model.media.isDocument(doc) || doc.sticker || backend.model.media.mimeType(doc)));
}

function disposePendingSticker() {
  pendingStickerMiddleware?.destroy();
  pendingStickerMiddleware = undefined;
}

function disposeActiveSticker() {
  activeStickerMiddleware?.destroy();
  activeStickerMiddleware = undefined;
}

function resetGiftSticker() {
  giftStickerSeq++;
  disposePendingSticker();
  disposeActiveSticker();
  giftStickerHost.value?.replaceChildren();
}

async function mountGiftSticker() {
  const doc = snapshot.value.giftDocument;
  const seq = ++giftStickerSeq;
  disposePendingSticker();

  if(!isRenderableStickerDocument(doc)) {
    disposeActiveSticker();
    giftStickerHost.value?.replaceChildren();
    giftStickerFailed.value = true;
    return;
  }

  if(giftStickerFailed.value) {
    giftStickerFailed.value = false;
  }

  const host = giftStickerHost.value;
  if(!host) return;

  const nextMiddlewareHelper = getMiddleware();
  pendingStickerMiddleware = nextMiddlewareHelper;
  const middleware = nextMiddlewareHelper.get();
  const stage = document.createElement('div');
  stage.className = 'profile-detail-viewer-gift-sticker-stage';

  try {
    const result = await wrapSticker({
      div: stage,
      doc,
      height: 180,
      loop: true,
      middleware,
      play: true,
      static: false,
      width: 180
    });
    if(result?.render) {
      await result.render;
    }
    if(seq !== giftStickerSeq || !middleware() || !giftStickerHost.value) {
      if(pendingStickerMiddleware === nextMiddlewareHelper) {
        pendingStickerMiddleware = undefined;
      }
      nextMiddlewareHelper.destroy();
      return;
    }
    pendingStickerMiddleware = undefined;
    const previousMiddlewareHelper = activeStickerMiddleware;
    activeStickerMiddleware = nextMiddlewareHelper;
    giftStickerHost.value.replaceChildren(stage);
    giftStickerFailed.value = false;
    previousMiddlewareHelper?.destroy();
  } catch{
    if(pendingStickerMiddleware === nextMiddlewareHelper) {
      pendingStickerMiddleware = undefined;
    }
    nextMiddlewareHelper.destroy();
    if(seq === giftStickerSeq) {
      disposeActiveSticker();
      giftStickerHost.value?.replaceChildren();
      giftStickerFailed.value = true;
    }
  }
}

watch(
  [() => snapshot.value.kind, () => snapshot.value.giftDocument?.id ?? snapshot.value.giftDocument, giftStickerHost],
  ([kind, docKey]) => {
    if(kind !== 'gift' || !docKey) {
      resetGiftSticker();
      giftStickerFailed.value = false;
      return;
    }
    void mountGiftSticker();
  },
  {flush: 'post', immediate: true}
);

onMounted(() => {
  i18nAdapter.subscribe(() => {
    languageVersion.value++;
  }, lifecycle);
  unsubscribe = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  document.addEventListener('keydown', onKeydown, true);
  void props.controller.refresh();
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown, true);
  unsubscribe?.();
  resetGiftSticker();
  lifecycle.dispose();
  props.controller.dispose();
});
</script>

<template lang="pug">
.profile-detail-viewer(
  data-testid="profile-detail-viewer"
  :data-viewer-kind="snapshot.kind"
  role="dialog"
  aria-modal="true"
  :aria-label="snapshot.title"
  @click.self="close"
)
  .profile-detail-viewer-backdrop(aria-hidden="true" @click="close")
  .profile-detail-viewer-shell
    header.profile-detail-viewer-toolbar
      .profile-detail-viewer-heading
        strong {{ snapshot.title }}
        span(v-if="snapshot.isPublicPhoto") {{ t('MediaViewer.ProfilePublicPhoto') }}
        span(v-else-if="snapshot.avatarPosition") {{ snapshot.avatarPosition }}
      .profile-detail-viewer-actions
        Button.profile-detail-viewer-action(
          v-if="snapshot.kind === 'avatar'"
          variant="subtle"
          size="md"
          icon="zoomout"
          icon-size="xl"
          icon-only
          :disabled="!snapshot.canZoomOut"
          :aria-label="t('MediaZoomOut')"
          test-id="profile-detail-viewer-zoom-out"
          @click="zoomOut"
        )
        Button.profile-detail-viewer-action.profile-detail-viewer-action-label(
          v-if="snapshot.kind === 'avatar' && snapshot.isZoomed"
          variant="subtle"
          size="sm"
          aria-label="Reset zoom"
          test-id="profile-detail-viewer-zoom-reset"
          @click="resetZoom"
        ) {{ Math.round(snapshot.zoom * 100) }}%
        Button.profile-detail-viewer-action(
          v-if="snapshot.kind === 'avatar'"
          variant="subtle"
          size="md"
          icon="zoomin"
          icon-size="xl"
          icon-only
          :disabled="!snapshot.canZoomIn"
          :aria-label="t('MediaZoomIn')"
          test-id="profile-detail-viewer-zoom-in"
          @click="zoomIn"
        )
        Button.profile-detail-viewer-action(
          v-if="snapshot.kind === 'avatar'"
          variant="subtle"
          size="md"
          icon="rotate_right"
          icon-size="xl"
          icon-only
          aria-label="Rotate 90°"
          test-id="profile-detail-viewer-rotate"
          @click="rotatePhoto"
        )
        Button.profile-detail-viewer-action(
          v-if="snapshot.kind === 'avatar' && snapshot.canSetAsMain"
          variant="subtle"
          size="md"
          icon="checkround"
          icon-size="xl"
          icon-only
          :disabled="snapshot.settingMain"
          aria-label="Set as main photo"
          title="Set as main photo"
          test-id="profile-detail-viewer-set-main"
          @click="setAsMainPhoto"
        )
        Button.profile-detail-viewer-action(
          v-if="snapshot.kind === 'avatar' && snapshot.canDownload"
          variant="subtle"
          size="md"
          icon="download"
          icon-size="xl"
          icon-only
          :aria-label="t('MediaViewer.Context.Download')"
          test-id="profile-detail-viewer-download"
          @click="downloadPhoto"
        )
        Button.profile-detail-viewer-action(
          v-if="snapshot.kind === 'avatar' && snapshot.canReport && snapshot.canDownload"
          variant="subtle"
          size="md"
          icon="flag"
          icon-size="xl"
          icon-only
          :aria-label="t('ReportProfilePhoto')"
          test-id="profile-detail-viewer-report"
          @click="controller.reportPhoto()"
        )
        Button.profile-detail-viewer-action.profile-detail-viewer-action-danger(
          v-if="snapshot.kind === 'avatar' && snapshot.canDelete"
          variant="danger"
          size="md"
          icon="delete"
          icon-size="xl"
          icon-only
          :disabled="snapshot.deleting"
          :aria-label="t('Delete')"
          test-id="profile-detail-viewer-delete"
          @click="deletePhoto"
        )
        Button.profile-detail-viewer-close(
          variant="subtle"
          size="md"
          icon="close"
          icon-size="xl"
          icon-only
          :aria-label="t('Close')"
          test-id="profile-detail-viewer-close"
          @click="close"
        )
    main.profile-detail-viewer-stage
      Button.profile-detail-viewer-nav.profile-detail-viewer-nav-previous(
        v-if="snapshot.kind === 'avatar'"
        variant="subtle"
        size="md"
        icon="previous"
        icon-size="xl"
        icon-only
        :aria-label="t('Previous')"
        test-id="profile-detail-viewer-previous"
        :disabled="!snapshot.hasPrevious"
        @click="previous"
      )
      article.profile-detail-viewer-card(v-if="snapshot.kind === 'avatar'" data-testid="profile-avatar-viewer")
        .profile-detail-viewer-media(
          :class="{'is-zoomed': snapshot.isZoomed}"
          @wheel="onMediaWheel"
          @dblclick="toggleZoom"
        )
          .profile-detail-viewer-spinner(v-if="snapshot.loading" role="status")
          video(
            v-else-if="snapshot.avatarVideoUrl"
            :src="snapshot.avatarVideoUrl"
            :poster="snapshot.avatarUrl"
            :aria-label="snapshot.avatarLabel"
            :style="snapshot.mediaTransformStyle"
            autoplay
            loop
            muted
            playsinline
          )
          img(
            v-else-if="snapshot.avatarUrl"
            :src="snapshot.avatarUrl"
            :alt="snapshot.avatarLabel"
            :style="snapshot.mediaTransformStyle"
            decoding="async"
          )
          StateBlock.profile-detail-viewer-error(v-else-if="snapshot.error" kind="error" :message="t('Error.AnError')")
        footer.profile-detail-viewer-caption
          strong {{ snapshot.avatarLabel }}
          .profile-detail-viewer-caption-meta
            span.profile-detail-viewer-public-badge(
              v-if="snapshot.isPublicPhoto"
              data-testid="profile-detail-viewer-public-photo"
            ) {{ t('MediaViewer.ProfilePublicPhoto') }}
            span(v-else-if="snapshot.avatarPosition") {{ snapshot.avatarPosition }}
            span(v-if="snapshot.avatarDate" data-testid="profile-detail-viewer-date") {{ snapshot.avatarDate }}
      article.profile-detail-viewer-card.profile-detail-viewer-gift(
        v-if="snapshot.kind !== 'avatar'"
        data-testid="profile-gift-viewer"
      )
        .profile-detail-viewer-gift-art(:style="giftBackdropStyle()")
          .profile-detail-viewer-gift-halo
          .profile-detail-viewer-gift-sticker(
            v-if="snapshot.giftDocument && !giftStickerFailed"
            ref="giftStickerHost"
            data-testid="profile-detail-viewer-gift-sticker"
          )
          img(v-else-if="snapshot.giftUrl" :src="snapshot.giftUrl" alt="" decoding="async")
          span(
            v-if="!(snapshot.giftDocument && !giftStickerFailed) && !snapshot.giftUrl"
            aria-hidden="true"
          ) ✦
        .profile-detail-viewer-gift-details
          h1 {{ giftValue('title') }}
          p(v-if="hasGiftValue('message')") {{ giftValue('message') }}
          dl
            template(v-if="hasGiftValue('model')")
              dt {{ t('StarGiftModel') }}
              dd {{ giftValue('model') }}
            template(v-if="hasGiftValue('backdrop')")
              dt {{ t('StarGiftBackdrop') }}
              dd {{ giftValue('backdrop') }}
            template(v-if="hasGiftValue('pattern')")
              dt {{ t('StarGiftPattern') }}
              dd {{ giftValue('pattern') }}
          span.profile-detail-viewer-gift-pinned(
            v-if="snapshot.isGiftPinned"
            data-testid="profile-detail-viewer-gift-pinned"
          ) Pinned gift
      Button.profile-detail-viewer-nav.profile-detail-viewer-nav-next(
        v-if="snapshot.kind === 'avatar'"
        variant="subtle"
        size="md"
        icon="next"
        icon-size="xl"
        icon-only
        :aria-label="t('Next')"
        test-id="profile-detail-viewer-next"
        :disabled="!snapshot.hasNext"
        @click="next"
      )
    StateBlock.profile-detail-viewer-status(v-if="snapshot.error && snapshot.kind === 'gift'" kind="error" compact :message="t('Error.AnError')")
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.profile-detail-viewer {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--ds-color-white);
  background: var(--ds-viewer-bg);
  font: 400 var(--ds-text-xl)/1.4 system-ui, sans-serif;
}

.profile-detail-viewer-backdrop {
  position: absolute;
  inset: 0;
  background: var(--ds-viewer-backdrop);
}

.profile-detail-viewer-shell {
  position: relative;
  z-index: 1;
  display: grid;
  width: min(100%, var(--ds-size-1024));
  height: min(100%, var(--ds-size-960));
  grid-template-rows: auto minmax(0, 1fr);
  padding: var(--ds-space-4) var(--ds-space-6) var(--ds-space-6);
}

.profile-detail-viewer-toolbar {
  display: flex;
  min-height: var(--ds-space-12);
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-4);
}

.profile-detail-viewer-heading {
  display: grid;
  gap: var(--ds-space-0-5);
}

.profile-detail-viewer-heading span,
.profile-detail-viewer-caption span {
  color: var(--ds-viewer-text-muted);
  font-size: var(--ds-text-md);
}

.profile-detail-viewer-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--ds-space-2);
}

.profile-detail-viewer .profile-detail-viewer-action.ds-button,
.profile-detail-viewer .profile-detail-viewer-close.ds-button,
.profile-detail-viewer .profile-detail-viewer-nav.ds-button {
  display: grid;
  width: var(--ds-space-11);
  height: var(--ds-space-11);
  min-height: var(--ds-space-11);
  place-items: center;
  border: 0;
  border-radius: var(--ds-radius-round);
  color: var(--ds-color-white);
  background: var(--ds-viewer-control-bg);
  font-size: var(--ds-text-3xl);
  cursor: pointer;
}

.profile-detail-viewer .profile-detail-viewer-action-label.ds-button {
  width: auto;
  padding: 0 var(--ds-space-3);
  border-radius: var(--ds-radius-pill);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
}

.profile-detail-viewer .profile-detail-viewer-action.ds-button:not(:disabled):hover,
.profile-detail-viewer .profile-detail-viewer-action.ds-button:not(:disabled):focus-visible,
.profile-detail-viewer .profile-detail-viewer-close.ds-button:hover,
.profile-detail-viewer .profile-detail-viewer-close.ds-button:focus-visible,
.profile-detail-viewer .profile-detail-viewer-nav.ds-button:not(:disabled):hover,
.profile-detail-viewer .profile-detail-viewer-nav.ds-button:not(:disabled):focus-visible {
  color: var(--ds-color-white);
  background: var(--ds-viewer-surface-border);
}

.profile-detail-viewer .profile-detail-viewer-action-danger.ds-button:not(:disabled):hover,
.profile-detail-viewer .profile-detail-viewer-action-danger.ds-button:not(:disabled):focus-visible {
  color: var(--ds-color-red-light);
}

.profile-detail-viewer .profile-detail-viewer-action.ds-button:disabled,
.profile-detail-viewer .profile-detail-viewer-nav.ds-button:disabled {
  cursor: default;
  opacity: var(--ds-opacity-dim);
}

.profile-detail-viewer-stage {
  position: relative;
  display: grid;
  min-height: 0;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  justify-items: center;
  gap: var(--ds-space-4);
}

.profile-detail-viewer-card {
  display: grid;
  width: min(100%, var(--ds-size-800));
  max-height: 100%;
  min-height: 0;
  overflow: hidden;
  border-radius: var(--ds-radius-xl);
  background: var(--ds-viewer-surface);
  box-shadow: 0 var(--ds-space-5) var(--ds-space-16) var(--ds-black-32);
}

.profile-detail-viewer-media {
  display: grid;
  min-width: 0;
  min-height: 0;
  max-height: calc(100vh - var(--ds-size-180));
  overflow: hidden;
  place-items: center;
  background: var(--ds-viewer-bg-deepest);
  cursor: zoom-in;
}

.profile-detail-viewer-media.is-zoomed {
  cursor: zoom-out;
}

.profile-detail-viewer-media img,
.profile-detail-viewer-media video {
  display: block;
  width: 100%;
  max-height: calc(100vh - var(--ds-size-180));
  object-fit: contain;
  transition: transform var(--ds-duration-normal) ease;
}

.profile-detail-viewer-caption {
  display: flex;
  min-height: var(--ds-space-13);
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-4);
  padding: var(--ds-space-3) var(--ds-space-4);
}

.profile-detail-viewer-caption-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--ds-space-2-5);
}

.profile-detail-viewer-public-badge {
  padding: var(--ds-space-0-5) var(--ds-space-2);
  border-radius: var(--ds-radius-pill);
  color: var(--ds-color-white);
  background: var(--ds-viewer-control-bg);
  font-weight: var(--ds-weight-semibold);
}

.profile-detail-viewer-spinner {
  width: var(--ds-space-8);
  height: var(--ds-space-8);
  border: var(--ds-border-width-thick) solid var(--ds-viewer-text-slate-dark);
  border-top-color: var(--ds-color-blue-tg);
  border-radius: var(--ds-radius-round);
  animation: profile-detail-viewer-spin var(--ds-duration-long) linear infinite;
}

.profile-detail-viewer-error {
  --danger-color: var(--ds-color-red-light);
}

.profile-detail-viewer-gift {
  width: min(100%, var(--ds-size-420));
  padding: var(--ds-space-4);
  gap: var(--ds-space-4);
}

.profile-detail-viewer-gift-art {
  position: relative;
  display: grid;
  min-height: var(--ds-size-280);
  place-items: center;
  overflow: hidden;
  border-radius: var(--ds-radius-lg-xl);
  background: radial-gradient(circle at center, var(--profile-gift-center, var(--ds-premium-indigo)), var(--profile-gift-edge, var(--ds-premium-indigo-deep)));
}

.profile-detail-viewer-gift-halo {
  position: absolute;
  width: var(--ds-size-240);
  height: var(--ds-size-240);
  border-radius: var(--ds-radius-round);
  background: var(--ds-white-10);
  filter: blur(var(--ds-blur-lg));
}

.profile-detail-viewer-gift-sticker {
  position: relative;
  z-index: 1;
  display: grid;
  width: var(--ds-size-180);
  height: var(--ds-size-180);
  place-items: center;

  :deep(.profile-detail-viewer-gift-sticker-stage) {
    display: grid;
    width: 100%;
    height: 100%;
    place-items: center;
  }
}

.profile-detail-viewer-gift-art img {
  position: relative;
  z-index: 1;
  width: min(var(--ds-pct-70), var(--ds-size-240));
  max-height: var(--ds-size-240);
  object-fit: contain;
}

.profile-detail-viewer-gift-art span {
  position: relative;
  z-index: 1;
  color: var(--ds-white-80);
  font-size: var(--ds-text-5xl);
}

.profile-detail-viewer-gift-details {
  display: grid;
  gap: var(--ds-space-3);
  padding: var(--ds-space-1) var(--ds-space-2) var(--ds-space-2);
}

.profile-detail-viewer-gift-details h1,
.profile-detail-viewer-gift-details p {
  margin: 0;
}

.profile-detail-viewer-gift-details p {
  color: var(--ds-viewer-text-primary);
}

.profile-detail-viewer-gift-details dl {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--ds-space-1-5) var(--ds-space-3);
  margin: 0;
}

.profile-detail-viewer-gift-details dt {
  color: var(--ds-viewer-text-dim);
}

.profile-detail-viewer-gift-details dd {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-detail-viewer-gift-pinned {
  color: var(--ds-color-sky-550);
  font-weight: var(--ds-weight-semibold);
}

.profile-detail-viewer-status {
  position: absolute;
  bottom: var(--ds-space-3);
  left: var(--ds-pct-50);
  width: auto;
  transform: translateX(var(--ds-pct-neg-50));
  --danger-color: var(--ds-color-red-light);
}

@keyframes profile-detail-viewer-spin {
  to { transform: rotate(360deg); }
}

@media (max-width: bp.$tablet-sm) {
  .profile-detail-viewer-shell {
    height: 100%;
    padding: var(--ds-space-2);
  }

  .profile-detail-viewer-stage {
    gap: var(--ds-space-1);
  }

  .profile-detail-viewer-nav {
    width: var(--ds-space-9);
    height: var(--ds-space-9);
  }

  .profile-detail-viewer-card {
    border-radius: var(--ds-radius-lg);
  }

  .profile-detail-viewer-gift-art {
    min-height: var(--ds-size-200);
  }
}
</style>
