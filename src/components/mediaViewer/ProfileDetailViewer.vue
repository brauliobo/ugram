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

<style scoped>
.profile-detail-viewer {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: grid;
  place-items: center;
  color: #fff;
  background: #0b1119;
  font: 400 1rem/1.4 system-ui, sans-serif;
}

.profile-detail-viewer-backdrop {
  position: absolute;
  inset: 0;
  background: rgb(4 9 15 / 92%);
}

.profile-detail-viewer-shell {
  position: relative;
  z-index: 1;
  display: grid;
  width: min(100%, 1040px);
  height: min(100%, 900px);
  grid-template-rows: auto minmax(0, 1fr);
  padding: var(--ds-space-4) var(--ds-space-6) var(--ds-space-6);
}

.profile-detail-viewer-toolbar {
  display: flex;
  min-height: 3rem;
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
  color: #a6b5c7;
  font-size: var(--ds-text-md);
}

.profile-detail-viewer-close,
.profile-detail-viewer-nav {
  display: grid;
  width: 2.75rem;
  height: 2.75rem;
  place-items: center;
  border: 0;
  border-radius: 50%;
  color: #fff;
  background: rgb(35 48 63 / 88%);
  font-size: var(--ds-text-5xl);
  cursor: pointer;
}

.profile-detail-viewer-close:hover,
.profile-detail-viewer-close:focus-visible,
.profile-detail-viewer-nav:not(:disabled):hover,
.profile-detail-viewer-nav:not(:disabled):focus-visible {
  background: #2c4057;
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
  width: min(100%, 780px);
  max-height: 100%;
  min-height: 0;
  overflow: hidden;
  border-radius: var(--ds-radius-xl);
  background: #172331;
  box-shadow: 0 1.25rem 4rem rgb(0 0 0 / 32%);
}

.profile-detail-viewer-media {
  display: grid;
  min-width: 0;
  min-height: 0;
  max-height: calc(100vh - 11rem);
  place-items: center;
  background: #070b10;
}

.profile-detail-viewer-media img {
  display: block;
  width: 100%;
  max-height: calc(100vh - 11rem);
  object-fit: contain;
}

.profile-detail-viewer-caption {
  display: flex;
  min-height: 3.25rem;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-4);
  padding: var(--ds-space-3) var(--ds-space-4);
}

.profile-detail-viewer-spinner {
  width: 2rem;
  height: 2rem;
  border: .2rem solid #536981;
  border-top-color: #40a7e3;
  border-radius: 50%;
  animation: profile-detail-viewer-spin .8s linear infinite;
}

.profile-detail-viewer-error {
  padding: var(--ds-space-8);
  color: #ff8c8c;
}

.profile-detail-viewer-gift {
  width: min(100%, 440px);
  padding: var(--ds-space-4);
  gap: var(--ds-space-4);
}

.profile-detail-viewer-gift-art {
  position: relative;
  display: grid;
  min-height: 17rem;
  place-items: center;
  overflow: hidden;
  border-radius: var(--ds-radius-lg-xl);
  background: radial-gradient(circle at center, var(--profile-gift-center, #485ac2), var(--profile-gift-edge, #202a58));
}

.profile-detail-viewer-gift-halo {
  position: absolute;
  width: 15rem;
  height: 15rem;
  border-radius: 50%;
  background: rgb(255 255 255 / 10%);
  filter: blur(1rem);
}

.profile-detail-viewer-gift-art img {
  position: relative;
  z-index: 1;
  width: min(70%, 15rem);
  max-height: 15rem;
  object-fit: contain;
}

.profile-detail-viewer-gift-art span {
  position: relative;
  z-index: 1;
  color: rgb(255 255 255 / 80%);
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
  color: #c5d0dc;
}

.profile-detail-viewer-gift-details dl {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--ds-space-1-5) var(--ds-space-3);
  margin: 0;
}

.profile-detail-viewer-gift-details dt {
  color: #8fa4bb;
}

.profile-detail-viewer-gift-details dd {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-detail-viewer-gift-pinned {
  color: #53b7f5;
  font-weight: 600;
}

.profile-detail-viewer-status {
  position: absolute;
  bottom: .75rem;
  left: 50%;
  transform: translateX(-50%);
}

@keyframes profile-detail-viewer-spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 640px) {
  .profile-detail-viewer-shell {
    height: 100%;
    padding: var(--ds-space-2);
  }

  .profile-detail-viewer-stage {
    gap: var(--ds-space-1);
  }

  .profile-detail-viewer-nav {
    width: 2.25rem;
    height: 2.25rem;
  }

  .profile-detail-viewer-card {
    border-radius: var(--ds-radius-lg);
  }

  .profile-detail-viewer-gift-art {
    min-height: 13rem;
  }
}
</style>
