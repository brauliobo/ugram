<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {getIconContent} from '@components/icon';
import StickerMedia from '@components/vueTabs/StickerMedia.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import {REACTED_LIST_ALL, REACTED_LIST_READ, reactedListReactionKey} from '@components/popups/reactedListModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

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
    button.popup-close.btn-icon(
      type="button"
      :aria-label="t('Close')"
      data-testid="reacted-list-close"
      @click="controller.requestClose()"
    )
      span.tgico(aria-hidden="true") {{ getIconContent('close') }}
    .reacted-list-native__tabs(
      v-if="state.tabs.length"
      role="tablist"
      :aria-label="t('Reactions')"
    )
      button.reacted-list-native__tab(
        v-for="(tab, index) in state.tabs"
        :id="tabId(index)"
        :key="tab.id"
        type="button"
        role="tab"
        :aria-controls="panelId()"
        :aria-label="tabLabel(tab)"
        :aria-selected="state.selectedIndex === index"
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
      button.btn-transparent.primary(type="button" @click="controller.initialize()") {{ t('Community.Retry') }}
    .reacted-list-native__status(v-else-if="state.status === 'empty'" role="status") {{ t('NoReactions') }}
    template(v-else-if="selectedTab")
      .reacted-list-native__rows
        .reacted-list-native__row-wrap(v-for="row in selectedTab.rows" :key="row.key")
          button.reacted-list-native__row.row.hover-effect(
            type="button"
            :data-testid="rowTestId(row.peerId)"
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
          button.btn-icon.reacted-list-native__delete(
            v-if="row.deletable"
            type="button"
            :aria-label="t('DeleteReaction')"
            @click="controller.deleteReaction(row)"
          )
            span.tgico(aria-hidden="true") {{ getIconContent('delete') }}
      .reacted-list-native__status(v-if="selectedTab.loading" role="status") {{ t('Loading') }}
      .reacted-list-native__status(v-else-if="selectedTab.error" role="alert")
        span {{ t('Error.AnError') }}
        button.btn-transparent.primary(type="button" @click="controller.loadSelectedTab()") {{ t('Community.Retry') }}
      .reacted-list-native__status(v-else-if="isEmptyTab(selectedTab)" role="status") {{ t('NoReactions') }}
      button.reacted-list-native__more.btn-transparent.primary(
        v-else-if="!selectedTab.done"
        type="button"
        @click="controller.loadSelectedTab()"
      ) {{ t('Loading') }}
</template>
