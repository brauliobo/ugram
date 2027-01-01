<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import TopicIcon from '@components/TopicIcon.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import PickUserFolderTabs from '@components/popups/PickUserFolderTabs.vue';
import PickUserForwardFooter from '@components/popups/PickUserForwardFooter.vue';
import {isPickUserNavigationKey, movePickUserSelection} from '@components/popups/pickUserModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import CheckCircle from '@/vue/common/display/CheckCircle.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';
import '@components/popups/forward.scss';
import backend from '@backend';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const picker = props.popupProps.pickerController;
const snapshot = shallowRef(picker ? picker.getSnapshot() : {
  belowSearchRecentRows: [],
  belowSearchRecentTopics: [],
  mode: 'legacy',
  query: '',
  recentLists: [],
  recentTargetRows: [],
  recentTopics: [],
  remainingRows: [],
  remainingTopics: [],
  rows: [],
  selected: [],
  topicQuery: '',
  topics: []
});
const languageVersion = ref(0);
const search = ref();
const topicSearch = ref();
const folderTabsTarget = ref();
const legacyTabs = ref();
let observer;
let enhanceRafId;
let enhanceScheduled = false;
let unsubscribe;
let previousMode;

const selectedCount = computed(() => picker ? snapshot.value.selected.length :
  props.popupProps.selectedCount || 0);

const title = computed(() => {
  languageVersion.value;
  return snapshot.value.mode === 'topics' ? i18n.t('ChooseTopic') : props.popupProps.titleLangKey ? i18n.t(props.popupProps.titleLangKey) : '';
});

const hasBrowseRecentSplit = computed(() => !snapshot.value.query &&
  snapshot.value.recentTargetRows.length > 0 &&
  snapshot.value.remainingRows.length > 0);

const hasSearchRecentSection = computed(() => Boolean(snapshot.value.query) &&
  snapshot.value.belowSearchRecentRows.length > 0);

const primaryRecipientRows = computed(() => hasBrowseRecentSplit.value ?
  snapshot.value.recentTargetRows :
  snapshot.value.rows);

const secondaryRecipientRows = computed(() => {
  if(hasBrowseRecentSplit.value) return snapshot.value.remainingRows;
  if(hasSearchRecentSection.value) return snapshot.value.belowSearchRecentRows;
  return [];
});

const recipientSeparatorTestId = computed(() => hasSearchRecentSection.value ?
  'forward-search-recent-separator' :
  'forward-recent-targets-separator');

const secondaryGridTestId = computed(() => hasSearchRecentSection.value ?
  'forward-search-recent-list' :
  'forward-remaining-recipient-list');

const recipientSeparatorLabel = computed(() => {
  languageVersion.value;
  return hasSearchRecentSection.value ?
    i18n.t('Ugram.Share.RecentChats') :
    i18n.t('Ugram.Share.OtherChats');
});

const hasTopicsRecentSplit = computed(() => !snapshot.value.topicQuery &&
  snapshot.value.recentTopics.length > 0 &&
  snapshot.value.remainingTopics.length > 0);

const hasTopicSearchRecentSection = computed(() => Boolean(snapshot.value.topicQuery?.trim()) &&
  (snapshot.value.belowSearchRecentTopics?.length || 0) > 0);

const primaryTopics = computed(() => hasTopicsRecentSplit.value ?
  snapshot.value.recentTopics :
  snapshot.value.topics);

const secondaryTopics = computed(() => {
  if(hasTopicsRecentSplit.value) return snapshot.value.remainingTopics;
  if(hasTopicSearchRecentSection.value) return snapshot.value.belowSearchRecentTopics || [];
  return [];
});

const topicSeparatorTestId = computed(() => hasTopicSearchRecentSection.value ?
  'forward-topic-search-recent-separator' :
  'forward-topics-recent-separator');

const showEmptyTopics = computed(() => snapshot.value.mode === 'topics' &&
  !snapshot.value.loading &&
  !snapshot.value.error &&
  !primaryTopics.value.length &&
  !secondaryTopics.value.length);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function closeOrBack() {
  if(picker && snapshot.value.mode === 'topics') picker.back();
  else if(props.popupProps.canGoBack) props.popupProps.onBack();
  else props.controller.requestClose();
}

function onSearch(value) {
  const nextQuery = typeof value === 'string' ? value : value.currentTarget.value;
  if(snapshot.value.mode === 'topics') picker.setTopicQuery?.(nextQuery);
  else picker.setQuery(nextQuery);
}

function onScroll(event) {
  const target = event.currentTarget;
  if(target.scrollHeight - target.scrollTop - target.clientHeight < 120) void picker.loadMore();
}

function isSelectedTopic(topic) {
  return snapshot.value.selected.some((item) => item.key === topic.key);
}

function visibleLegacyRows() {
  if(!legacyTabs.value) return [];
  return [...legacyTabs.value.querySelectorAll('.selector.active .row[data-peer-id]')]
    .filter((row) => row.offsetParent !== null);
}

function enhanceLegacyRows() {
  if(!legacyTabs.value) return;
  const rows = legacyTabs.value.querySelectorAll('.selector.active .row[data-peer-id]');
  for(const row of rows) {
    if(!row.hasAttribute('role')) row.setAttribute('role', 'option');
    if(!row.hasAttribute('tabindex')) row.tabIndex = -1;
    const selectedValue = String(!!row.querySelector('input[type="checkbox"]:checked'));
    if(row.getAttribute('aria-selected') !== selectedValue) {
      row.setAttribute('aria-selected', selectedValue);
    }
  }
}

function scheduleEnhanceLegacyRows() {
  if(enhanceScheduled) return;
  enhanceScheduled = true;
  if(typeof requestAnimationFrame === 'function') {
    enhanceRafId = requestAnimationFrame(() => {
      enhanceRafId = undefined;
      enhanceScheduled = false;
      enhanceLegacyRows();
    });
    return;
  }
  queueMicrotask(() => {
    enhanceScheduled = false;
    enhanceLegacyRows();
  });
}

function navigationRows() {
  if(picker) {
    const selector = snapshot.value.mode === 'topics' ?
      '.popup-forward-topic' : '.popup-forward-recipient';
    return [...document.querySelectorAll(selector)];
  }
  return visibleLegacyRows();
}

function moveFocus(event) {
  const rows = navigationRows();
  if(!rows.length) return;
  const current = rows.indexOf(document.activeElement);
  const next = movePickUserSelection(current, event.key, rows.length);
  if(next < 0) return;
  event.preventDefault();
  rows[next].focus({preventScroll: true});
}

function handleKeydown(event) {
  if(isPickUserNavigationKey(event.key)) {
    moveFocus(event);
    return;
  }
  if(event.key === 'Escape') {
    if(picker && snapshot.value.mode === 'topics' && snapshot.value.topicQuery) {
      picker.setTopicQuery?.('');
      event.preventDefault();
      return;
    }
    if(picker && snapshot.value.mode === 'recipients' && snapshot.value.query) {
      picker.setQuery('');
      event.preventDefault();
      return;
    }
    if(props.popupProps.clearSearch?.()) {
      event.preventDefault();
      return;
    }
    closeOrBack();
    return;
  }
  if(!picker || (event.key !== 'Enter' && event.key !== ' ')) return;
  if(document.activeElement?.matches('.popup-forward-recipient, .popup-forward-topic')) {
    event.preventDefault();
    document.activeElement.click();
  }
}

function hasForwardFooter() {
  return props.popupProps.footer && props.popupProps.footer.type === 'forward-message';
}

const footerButton = computed(() => props.popupProps.footerButtonProps || {});

function footerLabel() {
  const {langKey, emptyLangKey} = footerButton.value;
  return t((!selectedCount.value && emptyLangKey) || langKey || 'Send');
}

onMounted(() => {
  if(!picker) {
    legacyTabs.value?.append(props.popupProps.tabsContainer);
    observer = new MutationObserver(scheduleEnhanceLegacyRows);
    observer.observe(legacyTabs.value, {childList: true, subtree: true});
    enhanceLegacyRows();
    props.popupProps.onMounted?.();
    return;
  }
  unsubscribe = picker.subscribe((value) => {
    const shouldFocusSearch = previousMode === undefined || previousMode !== value.mode;
    previousMode = value.mode;
    snapshot.value = value;
    props.popupProps.footer?.controller?.setSelectedPeerIds(value.selected.map(({peerId}) => peerId));
    if(shouldFocusSearch) {
      void nextTick(() => {
        const targetInput = value.mode === 'topics' ? topicSearch.value : search.value;
        targetInput?.focus({preventScroll: true});
      });
    }
  });
  i18n.subscribe(() => languageVersion.value++, lifecycle);
  void picker.loadMore();
});

onBeforeUnmount(() => {
  if(enhanceRafId !== undefined && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(enhanceRafId);
    enhanceRafId = undefined;
  }
  enhanceScheduled = false;
  unsubscribe?.();
  observer?.disconnect();
  picker?.destroy();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.pick-user-layout(@keydown.capture="handleKeydown")
  .popup-header
    Button.popup-close(
      variant="subtle"
      size="md"
      :icon="snapshot.mode === 'topics' ? 'arrow_prev' : 'close'"
      icon-size="lg"
      icon-only
      :aria-label="t(snapshot.mode === 'topics' ? 'Back' : 'Close')"
      @click="closeOrBack"
    )
    h2.popup-title {{ title }}
  .popup-body(v-if="picker")
    .popup-forward-search(v-if="snapshot.mode === 'recipients'")
      SearchInput(
        ref="search"
        autofocus
        :model-value="snapshot.query"
        :placeholder="t(popupProps.placeholder || 'Search')"
        :aria-label="t(popupProps.placeholder || 'Search')"
        input-test-id="forward-share-search"
        @update:model-value="onSearch"
      )
    .popup-forward-search(v-if="snapshot.mode === 'topics'")
      SearchInput(
        ref="topicSearch"
        autofocus
        :model-value="snapshot.topicQuery || ''"
        :placeholder="t('Search')"
        :aria-label="t('Search')"
        input-test-id="forward-topic-search"
        @update:model-value="onSearch"
      )
    .popup-forward-recent-lists(
      v-if="snapshot.mode === 'recipients' && !snapshot.query && snapshot.recentLists && snapshot.recentLists.length"
      data-testid="forward-recent-lists"
    )
      SectionHeader.popup-forward-recent-lists-label(variant="muted" :title="t('Ugram.Share.RecentLists')")
      .popup-forward-recent-lists-strip
        .ds-pill.ds-pill--subtle.ds-pill--removable.popup-forward-recent-list-chip(
          v-for="list in snapshot.recentLists"
          :key="list.id"
          :class="{'is-selected': list.selected}"
          :data-testid="`forward-recent-list-${list.id}`"
        )
          Button.popup-forward-recent-list-select(
            variant="subtle"
            size="xs"
            :aria-pressed="list.selected"
            :aria-label="list.tooltip"
            :title="list.tooltip"
            @click="picker.applyRecentList(list.id)"
          )
            span.popup-forward-recent-list-avatars(aria-hidden="true")
              SessionAvatar.popup-forward-recent-list-avatar(
                v-for="peerId in list.avatarPeerIds"
                :key="String(peerId)"
                :size="22"
                :peer-id="peerId"
                :saved-messages="Boolean(backend.session.peekMyId() && peerId === backend.session.peekMyId())"
                :middleware="controller.middleware"
              )
            span.popup-forward-recent-list-count {{ list.count }}
          Button.ds-pill__remove.popup-forward-recent-list-remove(
            variant="subtle"
            size="xs"
            icon="close"
            icon-size="xs"
            icon-only
            :aria-label="t('Remove')"
            :test-id="`forward-recent-list-remove-${list.id}`"
            @click.stop="picker.removeRecentList(list.id)"
          )
    .popup-forward-recipients-scroll(
      v-if="snapshot.mode === 'recipients'"
      data-testid="forward-recipients-scroll"
      @scroll.passive="onScroll"
    )
      .popup-forward-grid(
        role="listbox"
        aria-multiselectable="true"
        :class="{'is-empty': !primaryRecipientRows.length}"
        data-testid="forward-share-recipient-list"
      )
        Button.popup-forward-recipient(
          v-for="row in primaryRecipientRows"
          :key="String(row.peerId)"
          variant="subtle"
          role="option"
          :aria-selected="row.selected"
          :data-peer-id="row.peerId"
          :test-id="`forward-recipient-${row.peerId}`"
          @click="picker.activatePeer(row.peerId)"
        )
          .popup-forward-avatar
            SessionAvatar(:peer-id="row.peerId" :saved-messages="row.isSavedMessages" :size="64" :middleware="controller.middleware")
            span.popup-forward-avatar-topic(
              v-if="row.selectedTopic"
              :title="row.selectedTopic.title"
              data-testid="forward-recipient-selected-topic-icon"
              aria-hidden="true"
            )
              SessionAvatar.popup-forward-avatar-topic-glyph(
                v-if="row.selectedTopic.isMonoforum && row.selectedTopic.monoforumPeerId"
                :peer-id="row.selectedTopic.monoforumPeerId"
                :size="18"
                :middleware="controller.middleware"
              )
              TopicIcon.popup-forward-avatar-topic-glyph(
                v-else=""
                :topic="row.selectedTopic.source"
                :middleware="controller.middleware"
              )
            CheckCircle.popup-forward-selection(v-if="row.selected" checked size="md")
          span.popup-forward-recipient-title(:title="row.title") {{ row.title }}
          span.popup-forward-recipient-topic(
            v-if="row.selectedTopic"
            :title="row.selectedTopic.title"
            data-testid="forward-recipient-selected-topic"
          ) {{ row.selectedTopic.title }}
      .popup-forward-grid-separator(
        v-if="hasBrowseRecentSplit || hasSearchRecentSection"
        role="separator"
        :data-testid="recipientSeparatorTestId"
      )
        span.popup-forward-separator-label {{ recipientSeparatorLabel }}
        span.popup-forward-separator-line(aria-hidden="true")
      .popup-forward-grid.popup-forward-secondary-grid(
        v-if="secondaryRecipientRows.length"
        role="listbox"
        aria-multiselectable="true"
        :data-testid="secondaryGridTestId"
      )
        Button.popup-forward-recipient(
          v-for="row in secondaryRecipientRows"
          :key="String(row.peerId)"
          variant="subtle"
          role="option"
          :aria-selected="row.selected"
          :data-peer-id="row.peerId"
          :test-id="`forward-recipient-${row.peerId}`"
          @click="picker.activatePeer(row.peerId)"
        )
          .popup-forward-avatar
            SessionAvatar(:peer-id="row.peerId" :saved-messages="row.isSavedMessages" :size="64" :middleware="controller.middleware")
            span.popup-forward-avatar-topic(
              v-if="row.selectedTopic"
              :title="row.selectedTopic.title"
              data-testid="forward-recipient-selected-topic-icon"
              aria-hidden="true"
            )
              SessionAvatar.popup-forward-avatar-topic-glyph(
                v-if="row.selectedTopic.isMonoforum && row.selectedTopic.monoforumPeerId"
                :peer-id="row.selectedTopic.monoforumPeerId"
                :size="18"
                :middleware="controller.middleware"
              )
              TopicIcon.popup-forward-avatar-topic-glyph(
                v-else=""
                :topic="row.selectedTopic.source"
                :middleware="controller.middleware"
              )
            CheckCircle.popup-forward-selection(v-if="row.selected" checked size="md")
          span.popup-forward-recipient-title(:title="row.title") {{ row.title }}
          span.popup-forward-recipient-topic(
            v-if="row.selectedTopic"
            :title="row.selectedTopic.title"
            data-testid="forward-recipient-selected-topic"
          ) {{ row.selectedTopic.title }}
    .popup-forward-folder-target(v-if="popupProps.folderTabs" ref="folderTabsTarget")
      PickUserFolderTabs(
        :adapter="popupProps.folderTabs.adapter"
        :controller="popupProps.folderTabs.controller"
        :target="folderTabsTarget"
      )
    .popup-forward-topics(v-if="snapshot.mode === 'topics'" role="listbox" aria-multiselectable="true" data-testid="forward-topic-list")
      Button.popup-forward-topic(
        v-for="topic in primaryTopics"
        :key="topic.key"
        variant="subtle"
        full-width
        role="option"
        :aria-selected="isSelectedTopic(topic)"
        :test-id="`forward-topic-${topic.threadId}`"
        @click="picker.activateTopic(topic)"
      )
        SessionAvatar.popup-forward-topic-icon(
          v-if="topic.isMonoforum && topic.monoforumPeerId"
          :peer-id="topic.monoforumPeerId"
          :size="24"
          :middleware="controller.middleware"
        )
        TopicIcon.popup-forward-topic-icon(
          v-else=""
          :topic="topic.source"
          :middleware="controller.middleware"
        )
        span.popup-forward-topic-title {{ topic.title }}
        CheckCircle.popup-forward-selection(v-if="isSelectedTopic(topic)" checked size="md")
      .popup-forward-topics-separator(
        v-if="hasTopicsRecentSplit || hasTopicSearchRecentSection"
        role="separator"
        :aria-label="t(hasTopicSearchRecentSection ? 'Topics' : 'Ugram.Share.RecentTargets')"
        :data-testid="topicSeparatorTestId"
      )
        span.popup-forward-separator-label(v-if="hasTopicSearchRecentSection") {{ t('Topics') }}
        span.popup-forward-separator-line(aria-hidden="true")
      Button.popup-forward-topic(
        v-for="topic in secondaryTopics"
        :key="topic.key"
        variant="subtle"
        full-width
        role="option"
        :aria-selected="isSelectedTopic(topic)"
        :test-id="`forward-topic-${topic.threadId}`"
        @click="picker.activateTopic(topic)"
      )
        SessionAvatar.popup-forward-topic-icon(
          v-if="topic.isMonoforum && topic.monoforumPeerId"
          :peer-id="topic.monoforumPeerId"
          :size="24"
          :middleware="controller.middleware"
        )
        TopicIcon.popup-forward-topic-icon(
          v-else=""
          :topic="topic.source"
          :middleware="controller.middleware"
        )
        span.popup-forward-topic-title {{ topic.title }}
        CheckCircle.popup-forward-selection(v-if="isSelectedTopic(topic)" checked size="md")
      StateBlock(v-if="showEmptyTopics" kind="empty" compact test-id="forward-topics-empty" :message="t('NoTopics')")
    StateBlock(v-if="snapshot.loading" kind="loading" compact :message="t('Loading')")
    StateBlock(v-else-if="snapshot.error" kind="error" compact :message="t('Error.AnError')")
  .popup-body(v-if="!picker")
    .pick-user-tabs(ref="legacyTabs")
    PickUserFolderTabs(
      v-if="popupProps.folderTabs"
      :adapter="popupProps.folderTabs.adapter"
      :controller="popupProps.folderTabs.controller"
      :target="popupProps.folderTabs.target"
    )
  .popup-footer.popup-footer-abitlarger.popup-forward-footer(v-if="popupProps.showFooter")
    PickUserForwardFooter(
      v-if="hasForwardFooter()"
      :controller="popupProps.footer.controller"
    )
    Button.popup-footer-button.btn-primary(
      v-else=""
      :class="footerButton.class"
      :variant="footerButton.variant || 'primary'"
      size="lg"
      full-width
      :disabled="popupProps.busy || (!selectedCount && !footerButton.emptyLangKey && !footerButton.callback)"
      @click="controller.runDefaultAction($event)"
    ) {{ footerLabel() }}
</template>

<style lang="scss">
@use 'responsive-breakpoints' as bp;
.vue-popup-dialog.popup-forward {
  padding: var(--ds-space-4);

  .popup-container {
    width: min(var(--ds-size-480), calc(100vw - var(--ds-space-8)));
    height: min(var(--ds-size-696), calc(100dvh - var(--ds-space-8)));
    max-width: 100%;
    max-height: calc(100dvh - var(--ds-space-8));
  }

  .pick-user-layout {
    display: flex;
    min-height: 0;
    height: 100%;
    flex-direction: column;
  }

  .popup-body {
    display: flex;
    min-height: 0;
    flex-direction: column;
    overflow: hidden;
    padding: var(--ds-space-2) var(--ds-space-3) 0;
  }

  .popup-forward-search {
    flex: 0 0 auto;
    margin: 0 var(--ds-space-1) var(--ds-space-2);
  }

  .popup-forward-recent-lists {
    display: flex;
    flex: 0 0 auto;
    flex-direction: column;
    gap: var(--ds-space-1-5);
    margin: 0 var(--ds-space-1) var(--ds-space-2);
  }

  .popup-forward-recent-lists-label {
    padding: 0 var(--ds-space-1);
    font-size: var(--ds-text-xs);
  }

  .popup-forward-recent-lists-strip {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--ds-space-1-5);
    overflow: hidden;
    padding: var(--ds-space-0-5) 0;
  }

  .popup-forward-recent-list-chip {
    flex: 0 0 auto;
    gap: 0;
    max-width: var(--ds-size-240);
    padding: 0;

    &.is-selected {
      border-color: var(--ds-border-accent-strong);
      background: var(--ds-surface-accent-subtle);

      &:hover {
        background: var(--ds-surface-accent-hover);
      }
    }
  }

  .popup-forward-recent-list-select {
    display: inline-flex;
    min-width: 0;
    min-height: 0;
    align-items: center;
    gap: var(--ds-space-1-5);
    border: 0;
    padding: var(--ds-space-1) var(--ds-space-1-5);
    border-radius: var(--ds-radius-pill);
    background: transparent;
    color: inherit;
    cursor: pointer;
    font: inherit;
    text-align: start;
  }

  .popup-forward-recent-list-avatars {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;

    > .session-avatar {
      width: var(--ds-space-5-5);
      height: var(--ds-space-5-5);
      border: var(--ds-border-surface);
      border-radius: var(--ds-radius-round);

      + .session-avatar {
        margin-inline-start: calc(var(--ds-space-2) * -1);
      }
    }
  }

  .popup-forward-recent-list-count {
    display: inline-grid;
    flex: 0 0 auto;
    min-width: var(--ds-space-4-5);
    height: var(--ds-space-4-5);
    place-items: center;
    padding: 0 var(--ds-space-1);
    border-radius: var(--ds-radius-pill);
    background: var(--ds-surface-hover-strong);
    color: var(--secondary-text-color);
    font-size: var(--ds-text-2xs);
    font-weight: var(--ds-weight-semibold);
    line-height: var(--ds-leading-none);
  }

  .popup-forward-recent-list-chip.is-selected .popup-forward-recent-list-count {
    background: var(--primary-color);
    color: var(--ds-on-accent);
  }

  .popup-forward-recent-list-remove {
    width: var(--ds-space-5-5);
    height: var(--ds-space-5-5);
    min-height: 0;
    margin-inline-end: var(--ds-space-1);
    font-size: var(--ds-text-xs);
  }

  .popup-forward-recipients-scroll {
    min-height: 0;
    flex: 1;
    overflow-y: auto;
    padding: var(--ds-space-3) var(--ds-space-1) var(--ds-space-4);
    scrollbar-width: thin;
  }

  .popup-forward-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    grid-auto-rows: max-content;
    align-content: start;
    gap: var(--ds-space-3) var(--ds-space-2);

    &.is-empty {
      display: none;
    }
  }

  .popup-forward-grid-separator {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: var(--ds-space-2);
    margin: var(--ds-space-3) 0 var(--ds-space-2);
    padding: var(--ds-space-0-5) var(--ds-space-1);
    color: var(--secondary-text-color);
  }

  .popup-forward-topics-separator {
    display: flex;
    align-items: center;
    gap: var(--ds-space-2);
    padding: var(--ds-space-1-5) var(--ds-space-3);
    color: var(--secondary-text-color);
  }

  .popup-forward-separator-label {
    flex: 0 0 auto;
    font-size: var(--ds-text-xs);
    font-weight: var(--ds-weight-medium);
    line-height: var(--ds-leading-ratio-tight);
    opacity: var(--ds-opacity-soft);
  }

  .popup-forward-separator-line {
    flex: 1;
    height: var(--ds-border-width-hairline);
    background: var(--ds-border-subtle);
  }

  .popup-forward-recipient {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 0;
    min-height: 0;
    height: auto;
    gap: var(--ds-space-1-5);
    border: 0;
    padding: var(--ds-space-1-5) var(--ds-space-1);
    border-radius: var(--ds-radius-lg);
    background: transparent;
    color: inherit;
    cursor: pointer;
    text-align: center;

    transition: background-color var(--ds-duration-fast) var(--ds-ease-standard);

    > .ds-button__label {
      display: flex;
      flex-direction: column;
      align-items: center;
      width: 100%;
      min-width: 0;
      gap: var(--ds-space-1-5);
    }

    &:not([aria-selected='true']):hover,
    &:not([aria-selected='true']):focus-visible {
      background: var(--ds-hover-surface);
    }

    &[aria-selected='true'] {
      background: var(--ds-surface-accent-subtle);

      &:hover,
      &:focus-visible {
        background: var(--ds-surface-accent-hover);
      }
    }
  }

  .popup-forward-avatar {
    position: relative;
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: var(--ds-space-16);
    height: var(--ds-space-16);
    margin-inline: auto;
    min-height: var(--ds-space-16);
  }

  .popup-forward-avatar > .session-avatar {
    width: var(--ds-space-16);
    height: var(--ds-space-16);
  }

  .popup-forward-avatar-topic {
    position: absolute;
    left: calc(var(--ds-space-0-5) * -1);
    bottom: calc(var(--ds-space-0-5) * -1);
    display: grid;
    place-items: center;
    width: var(--ds-space-6);
    height: var(--ds-space-6);
    border: var(--ds-border-width-medium) solid var(--surface-color, var(--ds-color-gray-925));
    border-radius: var(--ds-radius-round);
    background: var(--surface-color);
    overflow: hidden;
  }

  .popup-forward-avatar-topic-glyph {
    width: var(--ds-space-4-5);
    height: var(--ds-space-4-5);
  }

  .popup-forward-avatar > .popup-forward-selection {
    position: absolute;
    right: calc(var(--ds-space-0-5) * -1);
    bottom: calc(var(--ds-space-0-5) * -1);
    border: var(--ds-border-width-medium) solid var(--surface-color, var(--ds-color-gray-925));
  }

  .popup-forward-recipient-title {
    display: block;
    width: 100%;
    min-height: var(--ds-em-1-25);
    overflow: hidden;
    font-size: var(--type-secondary-size, var(--ds-text-lg));
    line-height: var(--ds-leading-ratio-tight);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .popup-forward-recipient-topic {
    display: block;
    width: 100%;
    overflow: hidden;
    color: var(--primary-color);
    font-size: var(--ds-text-xs);
    font-weight: var(--ds-weight-medium);
    line-height: var(--ds-leading-ratio-tight);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .popup-forward-topics {
    min-height: 0;
    flex: 1;
    overflow-y: auto;
  }

  .popup-forward-topic {
    display: flex;
    width: 100%;
    min-height: var(--ds-space-14);
    align-items: center;
    gap: var(--ds-space-3);
    border: 0;
    border-radius: var(--ds-radius-lg);
    padding: var(--ds-space-2) var(--ds-space-3);
    background: transparent;
    color: inherit;
    text-align: start;

    transition: background-color var(--ds-duration-fast) var(--ds-ease-standard);

    > .ds-button__label {
      display: flex;
      flex-direction: column;
      align-items: center;
      width: 100%;
      min-width: 0;
      gap: var(--ds-space-1-5);
    }

    &:not([aria-selected='true']):hover,
    &:not([aria-selected='true']):focus-visible {
      background: var(--ds-hover-surface);
    }

    &[aria-selected='true'] {
      background: var(--ds-surface-accent-subtle);

      &:hover,
      &:focus-visible {
        background: var(--ds-surface-accent-hover);
      }
    }

    > .ds-button__label {
      display: flex;
      align-items: center;
      width: 100%;
      min-width: 0;
      gap: var(--ds-space-3);
    }

    .popup-forward-topic-title {
      min-width: 0;
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .popup-forward-topic-icon {
    flex: 0 0 auto;
    width: var(--ds-space-6);
    height: var(--ds-space-6);
    color: var(--secondary-text-color);
  }

  .popup-forward-footer {
    position: relative;
    flex: 0 0 auto;
    min-height: 0;
    padding: 0;
    background: var(--surface-color);
    transform: none;
  }

  .popup-forward-footer > .popup-footer-button.btn-primary {
    width: calc(100% - var(--ds-space-6));
    margin: var(--ds-space-2-5) var(--ds-space-3) var(--ds-space-3);
  }

  .popup-forward-footer-content {
    padding: var(--ds-space-2-5) var(--ds-space-3) max(var(--ds-space-3), env(safe-area-inset-bottom, var(--ds-space-0)));
    border-top: var(--ds-border);

    &.is-hidden {
      display: none;
    }
  }

  .popup-forward-footer-item {
    position: static !important;
    inset: auto;
    width: 100%;
  }
}
</style>
