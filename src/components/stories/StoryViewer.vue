<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';

const props = defineProps({
  controller: {type: Object, required: true}
});

const snapshot = ref(props.controller.getSnapshot());
const mediaHost = ref();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
let unsubscribe;

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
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

function edit() {
  props.controller.edit();
}

onMounted(() => {
  unsubscribe = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  document.addEventListener('keydown', onKeydown, true);
  void props.controller.mount(mediaHost.value);
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown, true);
  unsubscribe?.();
  props.controller.dispose();
  i18n.dispose?.();
});
</script>

<template lang="pug">
.story-viewer(
  data-testid="story-viewer"
  role="dialog"
  aria-modal="true"
  :aria-label="t('Stories')"
  @click.self="close"
)
  .story-viewer-backdrop(aria-hidden="true" @click="close")
  .story-viewer-shell
    header.story-viewer-toolbar
      span.story-viewer-counter(data-testid="story-viewer-counter") {{ snapshot.index + 1 }} / {{ snapshot.total }}
      .story-viewer-actions
        button.story-viewer-action(v-if="snapshot.canEdit" type="button" data-testid="story-viewer-edit" @click="edit") {{ t('Edit') }}
        button.story-viewer-action(v-if="snapshot.canViewers" type="button" data-testid="story-viewer-viewers" @click="props.controller.toggleViewers()") {{ t(snapshot.viewersVisible ? 'Close' : 'StoryViewers') }}
        button.story-viewer-action(v-if="snapshot.canViewers" type="button" data-testid="story-viewer-reactions" @click="props.controller.toggleReactions()") {{ t('Reactions') }}
        button.story-viewer-close(type="button" :aria-label="t('Close')" data-testid="story-viewer-close" @click="close")
          DsIcon(name="close" size="lg")
    main.story-viewer-stage
      button.story-viewer-navigation.story-viewer-navigation-previous(
        type="button"
        :aria-label="t('KeyboardShortcuts.Action.PreviousStory')"
        data-testid="story-viewer-previous"
        :disabled="!snapshot.hasPrevious || snapshot.loading"
        @click="previous"
      )
        DsIcon(name="previous" size="lg")
      article.story-viewer-card
        .story-viewer-media-host(:aria-busy="snapshot.loading")
          .story-viewer-media-slot(ref="mediaHost")
          .story-viewer-state-overlay(v-if="snapshot.loading || snapshot.error")
            DsStateBlock.story-viewer-state(v-if="snapshot.loading" kind="loading" :message="t('Loading')")
            DsStateBlock.story-viewer-state(v-else-if="snapshot.error" kind="error" :message="t('Error.AnError')")
        p.story-viewer-caption(v-if="snapshot.caption") {{ snapshot.caption }}
        aside.story-viewer-viewers-panel(v-if="snapshot.viewersVisible" data-testid="story-viewer-viewers-panel" aria-live="polite")
          DsStateBlock.story-viewer-state(v-if="snapshot.viewersLoading" kind="loading" compact :message="t('Loading')")
          DsStateBlock.story-viewer-state(v-else-if="snapshot.viewersError" kind="error" compact :message="t('Error.AnError')")
          DsStateBlock.story-viewer-state(v-else-if="!snapshot.viewers.length" kind="empty" compact :message="t('NobodyViews')")
          ul.story-viewer-viewers-list(v-else)
            li(v-for="viewer in snapshot.viewers" :key="viewer.peerId || viewer.title") {{ viewer.title }}
        aside.story-viewer-viewers-panel(v-if="snapshot.reactionsVisible" data-testid="story-viewer-reactions-panel" aria-live="polite")
          DsStateBlock.story-viewer-state(v-if="snapshot.reactionsLoading" kind="loading" compact :message="t('Loading')")
          DsStateBlock.story-viewer-state(v-else-if="snapshot.reactionsError" kind="error" compact :message="t('Error.AnError')")
          DsStateBlock.story-viewer-state(v-else-if="!snapshot.reactions.length" kind="empty" compact :message="t('NobodyViews')")
          ul.story-viewer-viewers-list(v-else)
            li(v-for="reaction in snapshot.reactions" :key="reaction.peerId || reaction.title")
              span {{ reaction.title }}
              span.story-viewer-reaction(v-if="reaction.reaction" :aria-label="t('Reactions')") {{ reaction.reaction.emoticon || reaction.reaction.document_id || '★' }}
      button.story-viewer-navigation.story-viewer-navigation-next(
        type="button"
        :aria-label="t('KeyboardShortcuts.Action.NextStory')"
        data-testid="story-viewer-next"
        :disabled="!snapshot.hasNext || snapshot.loading"
        @click="next"
      )
        DsIcon(name="next" size="lg")
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.story-viewer {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--ds-color-white);
  background: var(--ds-viewer-bg);
  font: 400 var(--ds-text-xl)/1.4 system-ui, sans-serif;
}

.story-viewer-backdrop {
  position: absolute;
  inset: 0;
  background: var(--ds-viewer-backdrop);
}

.story-viewer-shell {
  position: relative;
  z-index: 1;
  display: grid;
  width: min(100%, var(--ds-size-1024));
  height: min(100%, var(--ds-size-960));
  grid-template-rows: auto minmax(0, 1fr);
  padding: var(--ds-space-4) var(--ds-space-6) var(--ds-space-6);
}

.story-viewer-toolbar {
  display: flex;
  min-height: var(--ds-space-12);
  align-items: center;
  justify-content: space-between;
}

.story-viewer-counter {
  color: var(--ds-viewer-text-secondary);
  font-size: var(--ds-text-md);
}

.story-viewer-close,
.story-viewer-navigation {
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

.story-viewer-actions {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  margin-inline-start: auto;
}

.story-viewer-action {
  min-height: var(--ds-space-9);
  width: auto;
  padding: 0 var(--ds-space-3-5);
  border: 0;
  border-radius: var(--ds-radius-xl);
  color: var(--ds-color-white);
  background: var(--ds-viewer-control-bg);
  cursor: pointer;
  font-size: var(--ds-text-lg);
}

.story-viewer-close:hover,
.story-viewer-close:focus-visible,
.story-viewer-action:hover,
.story-viewer-action:focus-visible,
.story-viewer-navigation:not(:disabled):hover,
.story-viewer-navigation:not(:disabled):focus-visible {
  background: var(--ds-viewer-surface-border);
}

.story-viewer-navigation:disabled {
  cursor: default;
  opacity: var(--ds-opacity-dim);
}

.story-viewer-stage {
  display: grid;
  min-height: 0;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  justify-items: center;
  gap: var(--ds-space-4);
}

.story-viewer-card {
  display: grid;
  width: min(100%, var(--ds-size-720));
  max-height: 100%;
  min-height: 0;
  overflow: hidden;
  border-radius: var(--ds-radius-xl);
  background: var(--ds-viewer-surface);
  box-shadow: 0 var(--ds-space-5) var(--ds-space-16) var(--ds-black-32);
}

.story-viewer-media-host {
  position: relative;
  display: grid;
  min-width: min(0, 100%);
  min-height: 0;
  max-height: calc(100vh - var(--ds-size-160));
  place-items: center;
  overflow: hidden;
  background: var(--ds-viewer-bg);
}

.story-viewer-media-host :deep(.story-viewer-media) {
  display: grid;
  width: 100%;
  max-height: calc(100vh - var(--ds-size-160));
  place-items: center;
}

.story-viewer-media-host :deep(img),
.story-viewer-media-host :deep(video) {
  display: block;
  width: auto;
  max-width: 100%;
  height: auto;
  max-height: calc(100vh - var(--ds-size-160));
  object-fit: contain;
}

.story-viewer-media-slot {
  display: grid;
  width: 100%;
  min-height: 0;
  place-items: center;
}

.story-viewer-state-overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
}

.story-viewer-state {
  --secondary-text-color: var(--ds-viewer-text-secondary);
  --danger-color: var(--ds-color-red-pastel);
}

.story-viewer-caption {
  margin: 0;
  padding: var(--ds-space-3-5) var(--ds-space-4) var(--ds-space-4);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.story-viewer-viewers-panel {
  max-height: var(--ds-size-192);
  overflow: auto;
  padding: var(--ds-space-2-5) var(--ds-space-4) var(--ds-space-3-5);
  border-top: var(--ds-border-width-hairline) solid var(--ds-viewer-border-subtle);
}

.story-viewer-viewers-list {
  display: grid;
  gap: var(--ds-space-1-5);
  margin: 0;
  padding: 0;
  list-style: none;
}

.story-viewer-reaction {
  margin-inline-start: var(--ds-space-2);
  color: var(--ds-star-gold-pale);
}

@media (max-width: bp.$tablet-md) {
  .story-viewer-shell {
    width: 100%;
    height: 100%;
    padding-inline: var(--ds-space-3);
  }

  .story-viewer-stage {
    grid-template-columns: var(--ds-space-10) minmax(0, 1fr) var(--ds-space-10);
    gap: var(--ds-space-2);
  }

  .story-viewer-card {
    width: 100%;
  }
}
</style>
