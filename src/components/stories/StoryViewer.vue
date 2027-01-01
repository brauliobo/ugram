<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Icon from '@/vue/common/display/Icon.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import overlayCounter from '@helpers/overlayCounter';
import {toastNew} from '@components/toast';
import showStoriesStealthModePopup from '@components/popups/storiesStealthMode';
import {extractHashtagsFromText} from '@components/chat/hashtagsStore';
import {searchStories} from '@components/stories/search';
import {getAppSidebarRight} from '@components/sidebarRight/getAppSidebarRight';
import {handleShareStory} from '@components/stories/share';
import {copyTextToClipboard} from '@helpers/clipboard';
import backend from '@backend';

const props = defineProps({
  controller: {type: Object, required: true}
});

const snapshot = shallowRef(props.controller.getSnapshot());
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

const canViewStats = ref(false);
async function checkStatistics() {
  if(!backend.supports('statistics') || !backend.model.peer.isChannel(peer.value)) return;
  const peerId = snapshot.value.peerId;
  const full = await backend.profile.getFull({peerId});
  canViewStats.value = backend.model.peer.canViewStats(full);
}

const menuOpen = ref(false);
function toggleMenu() {
  menuOpen.value = !menuOpen.value;
  if(menuOpen.value) void checkStatistics().catch(() => toastNew({langPackKey: 'Error.AnError'}));
}
const busy = ref(false);
const story = computed(() => snapshot.value.story);
const peer = computed(() => backend.peers.peek(snapshot.value.peerId));
const tags = computed(() => extractHashtagsFromText(snapshot.value.caption));
const place = computed(() => backend.model.story.place(story.value));
const liked = computed(() => backend.model.story.hasReaction(story.value));
const incoming = computed(() => !backend.model.story.isOut(story.value));
const isPublic = computed(() => backend.model.story.isPublic(story.value));
const canShare = computed(() => isPublic.value && !backend.model.story.isNoForwards(story.value));
const canCopy = computed(() => isPublic.value && backend.model.peer.activeUsernames(peer.value).length);

async function act(action) {
  menuOpen.value = false;
  busy.value = true;
  const {peerId, story} = snapshot.value;
  try {
    if(action === 'statistics') {
      const {default: AppStatisticsTab} = await import('@components/sidebarRight/tabs/statistics');
      const sidebar = await getAppSidebarRight();
      close();
      sidebar.createTab(AppStatisticsTab).open(peerId.toChatId(), undefined, story.id);
      sidebar.toggleSidebar(true);
    }
    if(action === 'share') handleShareStory({peerId, story});
    if(action === 'copy') {
      await copyTextToClipboard(await backend.stories.exportStoryLink(peerId, story.id));
      toastNew({langPackKey: 'LinkCopied'});
    }
    if(action === 'like') await backend.stories.setLiked({peerId, storyId: story.id, liked: !liked.value});
    if(action === 'stealth') await showStoriesStealthModePopup({
      onActivate: () => toastNew({langPackKey: 'Stories.StealthMode.Activated.Title'})
    });
  } catch{
    toastNew({langPackKey: 'Error.AnError'});
  } finally {
    busy.value = false;
  }
}

function onKeydown(event) {
  if(overlayCounter.isOverlayActive) return;
  if(menuOpen.value) {
    if(event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      menuOpen.value = false;
    }
    return;
  }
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

function toggleMute() {
  props.controller.toggleMute?.();
}

function togglePause() {
  props.controller.togglePause?.();
}

function retry() {
  void props.controller.retry?.();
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
        button.story-viewer-action(v-if="snapshot.canViewers" type="button" data-testid="story-viewer-viewers" @click="props.controller.toggleViewers()") {{ t(snapshot.viewersVisible ? 'Close' : 'StoryViewers') }} {{ snapshot.viewersCount }}
        button.story-viewer-action(v-if="snapshot.canViewers" type="button" data-testid="story-viewer-reactions" @click="props.controller.toggleReactions()") {{ t('Reactions') }}
        button.story-viewer-close(
          v-if="incoming && !snapshot.loading && !snapshot.error"
          type="button" :aria-label="t(liked ? 'Story.Unlike' : 'Story.Like')" :aria-pressed="liked"
          :disabled="busy" data-testid="story-like" @click="act('like')"
        ) {{ liked ? '❤️' : '♡' }}
        .story-menu(v-if="incoming || canShare || canCopy || backend.model.peer.isChannel(peer)" @focusout="!$event.currentTarget.contains($event.relatedTarget) && (menuOpen = false)")
          button.story-viewer-close(
            type="button" :aria-label="t('More')" :aria-expanded="menuOpen"
            :disabled="busy" data-testid="story-more" @click="toggleMenu"
          )
            Icon(name="more" size="lg")
          .btn-menu.bottom-left.active(v-if="menuOpen" role="menu")
            button.btn-menu-item(v-if="canViewStats" type="button" @click="act('statistics')") {{ t('StoryStatistics') }}
            button.btn-menu-item(v-if="canShare" type="button" @click="act('share')") {{ t('Share') }}
            button.btn-menu-item(v-if="canCopy" type="button" @click="act('copy')") {{ t('CopyLink') }}
            button.btn-menu-item(v-if="incoming" type="button" @click="act('stealth')") {{ t('Stories.StealthMode.Title') }}
        button.story-viewer-close(type="button" :aria-label="t('Close')" data-testid="story-viewer-close" @click="close")
          Icon(name="close" size="lg")
    main.story-viewer-stage
      button.story-viewer-navigation.story-viewer-navigation-previous(
        type="button"
        :aria-label="t('KeyboardShortcuts.Action.PreviousStory')"
        data-testid="story-viewer-previous"
        :disabled="!snapshot.hasPrevious || snapshot.loading"
        @click="previous"
      )
        Icon(name="previous" size="lg")
      article.story-viewer-card(data-testid="story-viewer-card")
        .story-viewer-progress(v-if="snapshot.total > 0" data-testid="story-viewer-progress")
          span.story-viewer-progress-segment(
            v-for="segIdx in snapshot.total"
            :key="segIdx"
            :class="{'is-done': segIdx - 1 < snapshot.index, 'is-active': segIdx - 1 === snapshot.index}"
          )
        header.story-viewer-card-header(v-if="snapshot.authorName || snapshot.isVideo")
          .story-viewer-author
            strong.story-viewer-author-name(v-if="snapshot.authorName" data-testid="story-viewer-author") {{ snapshot.authorName }}
            span.story-viewer-author-time(v-if="snapshot.timeLabel") {{ snapshot.timeLabel }}
          .story-viewer-media-controls(v-if="snapshot.isVideo")
            button.story-viewer-media-btn(
              type="button"
              :aria-label="snapshot.paused ? 'Play' : 'Pause'"
              data-testid="story-viewer-pause"
              @click="togglePause"
            )
              Icon(:name="snapshot.paused ? 'play' : 'pause'" size="md")
            button.story-viewer-media-btn(
              type="button"
              :aria-label="snapshot.muted ? 'Unmute' : 'Mute'"
              data-testid="story-viewer-mute"
              @click="toggleMute"
            )
              Icon(:name="snapshot.muted ? 'mute' : 'unmute'" size="md")
        .story-viewer-media-host(:aria-busy="snapshot.loading")
          .story-viewer-media-slot(ref="mediaHost" data-testid="story-viewer-media-slot")
          .story-viewer-state-overlay(v-if="snapshot.loading || snapshot.error")
            StateBlock.story-viewer-state(v-if="snapshot.loading" kind="loading" :message="t('Loading')")
            StateBlock.story-viewer-state(
              v-else-if="snapshot.error"
              kind="error"
              :message="t('Error.AnError')"
              :action-label="t('Retry')"
              @action="retry"
            )
        p.story-viewer-caption(v-if="snapshot.caption" data-testid="story-viewer-caption") {{ snapshot.caption }}
        .story-search-actions(v-if="tags.length || place")
          button.story-viewer-action(v-for="tag in tags" :key="tag" type="button" @click="searchStories({hashtag: tag})") {{ '#' + tag }}
          button.story-viewer-action(v-if="place" type="button" @click="searchStories({place})") {{ place.title || t('StoryViewLocation') }}
        aside.story-viewer-viewers-panel(v-if="snapshot.viewersVisible" data-testid="story-viewer-viewers-panel" aria-live="polite")
          StateBlock.story-viewer-state(v-if="snapshot.viewersLoading" kind="loading" compact :message="t('Loading')")
          StateBlock.story-viewer-state(v-else-if="snapshot.viewersError" kind="error" compact :message="t('Error.AnError')")
          StateBlock.story-viewer-state(v-else-if="!snapshot.viewers.length" kind="empty" compact :message="t('NobodyViews')")
          ul.story-viewer-viewers-list(v-else)
            li(v-for="viewer in snapshot.viewers" :key="viewer.peerId || viewer.title") {{ viewer.title }}
        aside.story-viewer-viewers-panel(v-if="snapshot.reactionsVisible" data-testid="story-viewer-reactions-panel" aria-live="polite")
          StateBlock.story-viewer-state(v-if="snapshot.reactionsLoading" kind="loading" compact :message="t('Loading')")
          StateBlock.story-viewer-state(v-else-if="snapshot.reactionsError" kind="error" compact :message="t('Error.AnError')")
          StateBlock.story-viewer-state(v-else-if="!snapshot.reactions.length" kind="empty" compact :message="t('NobodyViews')")
          ul.story-viewer-viewers-list(v-else)
            li(v-for="reaction in snapshot.reactions" :key="reaction.peerId || reaction.title")
              span {{ reaction.title }}
              span.story-viewer-reaction(v-if="reaction.reaction" :aria-label="t('Reactions')") {{ reaction.reaction.emoticon || backend.model.media.customEmojiId(reaction.reaction) || '★' }}
      button.story-viewer-navigation.story-viewer-navigation-next(
        type="button"
        :aria-label="t('KeyboardShortcuts.Action.NextStory')"
        data-testid="story-viewer-next"
        :disabled="!snapshot.hasNext || snapshot.loading"
        @click="next"
      )
        Icon(name="next" size="lg")
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.story-viewer {
  position: fixed;
  z-index: var(--ds-z-viewport);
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
  padding: var(--ds-space-10) var(--ds-space-6) var(--ds-space-6);
}

.story-menu {
  position: relative;
  z-index: 4;
  color: var(--primary-text-color);
}

.story-viewer-toolbar {
  flex-wrap: wrap;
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
  flex-wrap: wrap;
  justify-content: flex-end;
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
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(100%, var(--ds-size-420));
  height: min(calc(100vh - var(--ds-size-160)), var(--ds-size-720));
  min-height: var(--ds-size-320);
  max-height: 100%;
  overflow: hidden;
  border-radius: var(--ds-radius-xl);
  background: var(--ds-viewer-surface);
  box-shadow: 0 var(--ds-space-5) var(--ds-space-16) var(--ds-black-32);
}

.story-viewer-progress {
  position: absolute;
  top: var(--ds-space-2);
  inset-inline: var(--ds-space-3);
  z-index: 3;
  display: flex;
  gap: var(--ds-space-1);
  pointer-events: none;
}

.story-viewer-progress-segment {
  flex: 1 1 0;
  height: var(--ds-space-0-5);
  border-radius: var(--ds-radius-pill);
  background: var(--ds-viewer-surface-border);
}

.story-viewer-progress-segment.is-done,
.story-viewer-progress-segment.is-active {
  background: var(--ds-color-white);
}

.story-viewer-card-header {
  position: absolute;
  top: var(--ds-space-4);
  inset-inline: var(--ds-space-3);
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  pointer-events: none;
}

.story-viewer-author {
  display: flex;
  align-items: baseline;
  gap: var(--ds-space-2);
  min-width: 0;
  text-shadow: 0 var(--ds-border-width-hairline) var(--ds-space-1) var(--ds-black-50);
}

.story-viewer-author-name {
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
  color: var(--ds-color-white);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.story-viewer-author-time {
  font-size: var(--ds-text-sm);
  color: var(--ds-viewer-text-secondary);
  white-space: nowrap;
}

.story-viewer-media-controls {
  display: flex;
  align-items: center;
  gap: var(--ds-space-1-5);
  pointer-events: auto;
}

.story-viewer-media-btn {
  display: grid;
  width: var(--ds-space-8);
  height: var(--ds-space-8);
  place-items: center;
  border: 0;
  border-radius: var(--ds-radius-round);
  color: var(--ds-color-white);
  background: var(--ds-viewer-control-bg);
  cursor: pointer;
}

.story-viewer-media-host {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: 0;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: var(--ds-viewer-bg);
}

.story-viewer-media-slot {
  position: relative;
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  align-items: center;
  justify-content: center;
}

.story-viewer-media-host :deep(.story-viewer-media) {
  position: relative;
  display: flex;
  width: 100%;
  height: 100%;
  align-items: center;
  justify-content: center;
}

.story-viewer-media-host :deep(img),
.story-viewer-media-host :deep(video) {
  position: static;
  display: block;
  width: 100%;
  height: 100%;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.story-viewer-state-overlay {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: grid;
  place-items: center;
}

.story-viewer-state {
  --secondary-text-color: var(--ds-viewer-text-secondary);
  --danger-color: var(--ds-color-red-pastel);
}

.story-search-actions {
  display: flex;
  overflow-x: auto;
  gap: var(--ds-space-2);
  padding: var(--ds-space-2);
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
