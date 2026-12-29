<script setup vapor>
import {onBeforeUnmount, onMounted, ref} from 'vue';

const props = defineProps({
  controller: {type: Object, required: true}
});

const snapshot = ref(props.controller.getSnapshot());
let unsubscribe;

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

function giftValue(key) {
  return snapshot.value.giftDetails?.[key] || '';
}

function hasGiftValue(key) {
  return Boolean(giftValue(key));
}

function giftBackdropStyle() {
  return snapshot.value.giftDetails?.backdropStyle;
}

onMounted(() => {
  unsubscribe = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  document.addEventListener('keydown', onKeydown, true);
  void props.controller.refresh();
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown, true);
  unsubscribe?.();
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
        span(v-if="snapshot.avatarPosition") {{ snapshot.avatarPosition }}
      button.profile-detail-viewer-close(type="button" aria-label="Close" data-testid="profile-detail-viewer-close" @click="close") ×
    main.profile-detail-viewer-stage
      button.profile-detail-viewer-nav.profile-detail-viewer-nav-previous(
        v-if="snapshot.kind === 'avatar'"
        type="button"
        aria-label="Previous photo"
        data-testid="profile-detail-viewer-previous"
        :disabled="!snapshot.hasPrevious"
        @click="previous"
      ) ‹
      article.profile-detail-viewer-card(v-if="snapshot.kind === 'avatar'" data-testid="profile-avatar-viewer")
        .profile-detail-viewer-media
          .profile-detail-viewer-spinner(v-if="snapshot.loading" role="status")
          img(v-else-if="snapshot.avatarUrl" :src="snapshot.avatarUrl" :alt="snapshot.avatarLabel" decoding="async")
          p.profile-detail-viewer-error(v-else-if="snapshot.error") Unable to load this profile photo.
        footer.profile-detail-viewer-caption
          strong {{ snapshot.avatarLabel }}
          span(v-if="snapshot.avatarPosition") {{ snapshot.avatarPosition }}
      article.profile-detail-viewer-card.profile-detail-viewer-gift(
        v-if="snapshot.kind !== 'avatar'"
        data-testid="profile-gift-viewer"
      )
        .profile-detail-viewer-gift-art(:style="giftBackdropStyle()")
          .profile-detail-viewer-gift-halo
          img(v-if="snapshot.giftUrl" :src="snapshot.giftUrl" alt="" decoding="async")
          span(
            v-if="!snapshot.giftUrl"
            aria-hidden="true"
          ) ✦
        .profile-detail-viewer-gift-details
          h1 {{ giftValue('title') }}
          p(v-if="hasGiftValue('message')") {{ giftValue('message') }}
          dl
            template(v-if="hasGiftValue('model')")
              dt Model
              dd {{ giftValue('model') }}
            template(v-if="hasGiftValue('backdrop')")
              dt Backdrop
              dd {{ giftValue('backdrop') }}
            template(v-if="hasGiftValue('pattern')")
              dt Pattern
              dd {{ giftValue('pattern') }}
          span.profile-detail-viewer-gift-pinned Pinned gift
      button.profile-detail-viewer-nav.profile-detail-viewer-nav-next(
        v-if="snapshot.kind === 'avatar'"
        type="button"
        aria-label="Next photo"
        data-testid="profile-detail-viewer-next"
        :disabled="!snapshot.hasNext"
        @click="next"
      ) ›
    p.profile-detail-viewer-status(v-if="snapshot.error && snapshot.kind === 'gift'") Unable to load gift artwork.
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
.profile-detail-viewer-caption span,
.profile-detail-viewer-status {
  color: var(--ds-viewer-text-muted);
  font-size: var(--ds-text-md);
}

.profile-detail-viewer-close,
.profile-detail-viewer-nav {
  display: grid;
  width: var(--ds-space-11);
  height: var(--ds-space-11);
  place-items: center;
  border: 0;
  border-radius: var(--ds-radius-round);
  color: var(--ds-color-white);
  background: var(--ds-viewer-control-bg);
  font-size: var(--ds-text-5xl);
  cursor: pointer;
}

.profile-detail-viewer-close:hover,
.profile-detail-viewer-close:focus-visible,
.profile-detail-viewer-nav:not(:disabled):hover,
.profile-detail-viewer-nav:not(:disabled):focus-visible {
  background: var(--ds-viewer-surface-border);
}

.profile-detail-viewer-nav:disabled {
  cursor: default;
  opacity: .3;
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
  place-items: center;
  background: var(--ds-viewer-bg-deepest);
}

.profile-detail-viewer-media img {
  display: block;
  width: 100%;
  max-height: calc(100vh - var(--ds-size-180));
  object-fit: contain;
}

.profile-detail-viewer-caption {
  display: flex;
  min-height: var(--ds-space-13);
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-4);
  padding: var(--ds-space-3) var(--ds-space-4);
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
  padding: var(--ds-space-8);
  color: var(--ds-color-red-light);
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
  font-weight: 600;
}

.profile-detail-viewer-status {
  position: absolute;
  bottom: var(--ds-space-3);
  left: var(--ds-pct-50);
  transform: translateX(var(--ds-pct-neg-50));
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
