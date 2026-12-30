<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {getIconContent} from '@components/icon';
import StickerMedia from '@components/vueTabs/StickerMedia.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import {REACTED_LIST_ALL, REACTED_LIST_READ, reactedListReactionKey} from '@components/popups/reactedListModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsTogglePill from '@/vue/common/DsTogglePill.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});
const adapterLifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const list = shallowRef();
const snapshot = shallowRef(props.controller.getSnapshot());
let unsubscribe;
let restoreFocusAfterRecovery = false;

const state = computed(() => snapshot.value.reactedList);
const selectedTab = computed(() => state.value?.tabs[state.value.selectedIndex]);
const titleId = computed(() => `${snapshot.value.testId}-title`);
const rtl = computed(() => snapshot.value.rtl ?? i18n.getSnapshot().isRTL);
const direction = computed(() => rtl.value ? 'rtl' : 'ltr');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function tabLabel(tab) {
  if(tab.kind === REACTED_LIST_READ) return `${t('Chat.ContextMenu.Read')} ${tab.count}`;
  if(tab.kind === REACTED_LIST_ALL) return `${t('Reactions')} ${tab.count}`;
  const reaction = tab.reaction?._ === 'reactionEmoji' ? tab.reaction.emoticon : t('Reactions');
  return `${reaction} ${tab.count}`;
}

function tabId(index) {
  return `${snapshot.value.testId}-tab-${index}`;
}

function panelId() {
  return `${snapshot.value.testId}-panel`;
}

function rowTestId(peerId) {
  return `reacted-list-peer-${peerId}`;
}

function selectTab(index, focus = false) {
  props.controller.selectTab(index);
  if(focus) {
    void nextTick(() => document.getElementById(tabId(index))?.focus());
  }
}

function moveTab(event, index) {
  const count = state.value.tabs.length;
  let next;
  if(event.key === 'ArrowRight') next = (index + (rtl.value ? -1 : 1) + count) % count;
  else if(event.key === 'ArrowLeft') next = (index + (rtl.value ? 1 : -1) + count) % count;
  else if(event.key === 'Home') next = 0;
  else if(event.key === 'End') next = count - 1;
  else return;
  event.preventDefault();
  selectTab(next, true);
}

function reactionDocument(reaction) {
  return state.value.reactionDocuments[reactedListReactionKey(reaction)];
}

function isEmojiReaction(reaction) {
  return reaction?._ === 'reactionEmoji';
}

function isEmptyTab(tab) {
  return tab.loaded && !tab.rows.length;
}

function loadIfNeeded() {
  const element = list.value;
  if(
    !element ||
    !selectedTab.value ||
    selectedTab.value.loading ||
    selectedTab.value.error ||
    selectedTab.value.done
  ) return;
  if(element.scrollHeight - element.scrollTop - element.clientHeight < 96) props.controller.loadSelectedTab();
}

watch(() => [selectedTab.value?.rows.length, selectedTab.value?.loading], () => {
  void nextTick(loadIfNeeded);
});

watch(
  () => [state.value.status, selectedTab.value?.error, selectedTab.value?.loading],
  ([status, error, loading]) => {
    if(status === 'error' || error) restoreFocusAfterRecovery = true;
    if(restoreFocusAfterRecovery && status === 'ready' && !error && !loading) {
      restoreFocusAfterRecovery = false;
      void nextTick(() => document.getElementById(tabId(state.value.selectedIndex))?.focus());
    }
  }
);

onMounted(() => {
  unsubscribe = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  i18n.subscribe(() => languageVersion.value++, adapterLifecycle);
});

onBeforeUnmount(() => {
  unsubscribe?.();
  adapterLifecycle.dispose();
});
</script>

<template lang="pug">
.reacted-list-native(:dir="direction")
  h2.sr-only(:id="titleId") {{ t('Reactions') }}
  header.reacted-list-native__header
    DsButton.popup-close(
      variant="subtle"
      size="md"
      icon="close"
      icon-only
      :aria-label="t('Close')"
      test-id="reacted-list-close"
      @click="controller.requestClose()"
    )
    .reacted-list-native__tabs(
      v-if="state.tabs.length"
      role="tablist"
      :aria-label="t('Reactions')"
    )
      DsTogglePill.reacted-list-native__tab(
        v-for="(tab, index) in state.tabs"
        :id="tabId(index)"
        :key="tab.id"
        role="tab"
        size="sm"
        :aria-controls="panelId()"
        :aria-label="tabLabel(tab)"
        :aria-selected="String(state.selectedIndex === index)"
        :active="state.selectedIndex === index"
        :data-tab-kind="tab.kind"
        :tabindex="state.selectedIndex === index ? 0 : -1"
        @click="selectTab(index)"
        @keydown="moveTab($event, index)"
      )
        span.reacted-list-native__tab-icon(aria-hidden="true")
          span.tgico(v-if="tab.kind === REACTED_LIST_READ") {{ getIconContent('checks') }}
          span.tgico(v-else-if="tab.kind === REACTED_LIST_ALL") {{ getIconContent('reactions') }}
          StickerMedia(
            v-else-if="reactionDocument(tab.reaction)"
            :controller-factory="popupProps.stickerControllerFactory"
            :document="reactionDocument(tab.reaction)"
            :manager="controller.managers.appStickersManager"
            :size="24"
            group="REACTIONS-LIST"
          )
          span(v-else-if="isEmojiReaction(tab.reaction)") {{ tab.reaction.emoticon }}
          span.tgico(v-else="") {{ getIconContent('reactions') }}
        span.reacted-list-native__tab-count {{ tab.count }}
  .reacted-list-native__content(
    ref="list"
    :id="panelId()"
    role="tabpanel"
    :aria-labelledby="state.tabs.length ? tabId(state.selectedIndex) : undefined"
    data-testid="reacted-list-scroll"
    tabindex="0"
    @scroll.passive="loadIfNeeded"
  )
    .reacted-list-native__status(v-if="state.status === 'loading'" role="status") {{ t('Loading') }}
    .reacted-list-native__status(v-else-if="state.status === 'error'" role="alert")
      span {{ t('Error.AnError') }}
      DsButton(variant="ghost" size="sm" @click="controller.initialize()") {{ t('Community.Retry') }}
    .reacted-list-native__status(v-else-if="state.status === 'empty'" role="status") {{ t('NoReactions') }}
    template(v-else-if="selectedTab")
      .reacted-list-native__rows
        .reacted-list-native__row-wrap(v-for="row in selectedTab.rows" :key="row.key")
          DsButton.reacted-list-native__row.row.hover-effect(
            variant="subtle"
            full-width
            :test-id="rowTestId(row.peerId)"
            @click="controller.openPeer(row.peerId)"
            @contextmenu="controller.openDeleteReactionMenu($event, row)"
          )
            .row-media.row-media-abitbigger
              SessionAvatar(
                :controller-factory="popupProps.avatarControllerFactory"
                :peer-id="row.peerId"
                :size="54"
                :middleware="controller.middleware"
              )
            .row-row
              .row-title {{ row.title }}
              .row-subtitle
                span.tgico.reacted-list-native__checks(v-if="row.mine" aria-hidden="true") {{ getIconContent(row.reaction ? 'reactions' : 'checks') }}
                span {{ row.subtitle }}
            .reacted-list-native__reaction(v-if="row.reaction" aria-hidden="true")
              StickerMedia(
                v-if="reactionDocument(row.reaction)"
                :controller-factory="popupProps.stickerControllerFactory"
                :document="reactionDocument(row.reaction)"
                :manager="controller.managers.appStickersManager"
                :size="24"
                group="REACTIONS-LIST"
              )
              span(v-else-if="row.reaction._ === 'reactionEmoji'") {{ row.reaction.emoticon }}
              span.tgico(v-else="") {{ getIconContent('reactions') }}
          DsButton.reacted-list-native__delete(
            v-if="row.deletable"
            variant="subtle"
            size="sm"
            icon="delete"
            icon-only
            :aria-label="t('DeleteReaction')"
            @click="controller.deleteReaction(row)"
          )
      .reacted-list-native__status(v-if="selectedTab.loading" role="status") {{ t('Loading') }}
      .reacted-list-native__status(v-else-if="selectedTab.error" role="alert")
        span {{ t('Error.AnError') }}
        DsButton(variant="ghost" size="sm" @click="controller.loadSelectedTab()") {{ t('Community.Retry') }}
      .reacted-list-native__status(v-else-if="isEmptyTab(selectedTab)" role="status") {{ t('NoReactions') }}
      DsButton.reacted-list-native__more(
        v-else-if="!selectedTab.done"
        variant="ghost"
        size="sm"
        @click="controller.loadSelectedTab()"
      ) {{ t('Loading') }}
</template>

<style lang="scss">
@use 'responsive-breakpoints' as bp;
@use "@/scss/shared" as *;

.popup-reacted-list-native {
  --popup-width: var(--ds-size-400);
  --popup-max-width: var(--ds-size-400);
  --popup-height: min(var(--ds-size-600), calc(100dvh - var(--ds-space-8)));

  .popup-container {
    width: min(var(--popup-width), calc(100vw - var(--ds-space-8)));
    height: var(--popup-height);
    max-height: calc(100dvh - var(--ds-space-8));
    overflow: hidden;
  }
}

.reacted-list-native {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  height: 100%;
  color: var(--primary-text-color);
}

.reacted-list-native__header {
  display: flex;
  align-items: center;
  min-height: var(--ds-space-14);
  padding: var(--ds-space-1) var(--ds-space-3) var(--ds-space-2);
  border-bottom: var(--ds-border);
  background: var(--surface-color);
}

.reacted-list-native__header .popup-close {
  flex: 0 0 var(--ds-space-10);
  margin-inline-end: var(--ds-space-2);
}

.reacted-list-native__tabs {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  gap: var(--ds-space-1-5);
  min-width: 0;
  overflow: hidden;
}

.reacted-list-native__tab {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-1);
  min-width: var(--ds-space-13);
  height: var(--ds-space-10);
  padding: 0 var(--ds-space-3);
  border: 0;
  border-radius: var(--ds-radius-2xl);
  background: var(--light-filled-primary-color);
  color: var(--primary-color);
  cursor: pointer;
}

.reacted-list-native__tab[aria-selected="true"] {
  background: var(--primary-color);
  color: var(--primary-text-color);
}

.reacted-list-native__tab:focus-visible,
.reacted-list-native__row:focus-visible,
.reacted-list-native__delete:focus-visible {
  outline: var(--ds-border-width-medium) solid var(--primary-color);
  outline-offset: calc(var(--ds-space-0-5) * -1);
}

.reacted-list-native__tab-icon {
  display: grid;
  place-items: center;
  width: var(--ds-space-6);
  height: var(--ds-space-6);
  font-size: var(--ds-text-2xl);
}

.reacted-list-native__tab-count {
  font-size: var(--type-secondary-size);
  font-weight: var(--font-weight-bold);
}

.reacted-list-native__content {
  min-height: 0;
  overflow-y: auto;
  background: var(--surface-color);
}

.reacted-list-native__rows {
  padding: var(--ds-space-2) 0;
}

.reacted-list-native__row-wrap {
  position: relative;
}

.reacted-list-native__row {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: var(--ds-size-72);
  padding: var(--ds-space-2) var(--ds-space-12) var(--ds-space-2) var(--ds-space-4);
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  text-align: start;

  .ds-button__label {
    display: flex;
    align-items: center;
    width: 100%;
    min-width: 0;
  }
}

[dir="rtl"] .reacted-list-native__row {
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-2) var(--ds-space-12);
}

.reacted-list-native__row .row-media {
  margin-inline-end: var(--ds-space-3);
}

.reacted-list-native__row .row-row {
  min-width: 0;
}

.reacted-list-native__row .row-title,
.reacted-list-native__row .row-subtitle {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reacted-list-native__row .row-subtitle {
  display: flex;
  align-items: center;
  gap: var(--ds-space-1);
  color: var(--secondary-text-color);
}

.reacted-list-native__reaction {
  display: grid;
  flex: 0 0 var(--ds-space-6);
  place-items: center;
  width: var(--ds-space-6);
  height: var(--ds-space-6);
  margin-inline-start: auto;
  font-size: var(--ds-text-2xl);
}

.reacted-list-native__checks {
  color: var(--primary-color);
}

.reacted-list-native__delete {
  position: absolute;
  inset-block-start: var(--ds-space-4);
  inset-inline-end: var(--ds-space-2);
  opacity: 0;
}

.reacted-list-native__row-wrap:hover .reacted-list-native__delete,
.reacted-list-native__delete:focus-visible {
  opacity: 1;
}

.reacted-list-native__status {
  display: grid;
  place-items: center;
  gap: var(--ds-space-2);
  min-height: var(--ds-size-96);
  padding: var(--ds-space-4);
  color: var(--secondary-text-color);
  text-align: center;
}

.reacted-list-native__more {
  display: block;
  margin: 0 auto var(--ds-space-4);
}

@media (max-width: bp.$mobile-sm) {
  .popup-reacted-list-native {
    --popup-height: min(var(--ds-size-600), calc(100dvh - var(--ds-space-6)));

    .popup-container {
      width: calc(100vw - var(--ds-space-6));
      max-height: calc(100dvh - var(--ds-space-6));
    }
  }

  .reacted-list-native__tab {
    min-width: var(--ds-space-12);
    padding-inline: var(--ds-space-2-5);
  }
}
</style>
