<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
import TopicIcon from '@components/TopicIcon.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import PickUserFolderTabs from '@components/popups/PickUserFolderTabs.vue';
import PickUserForwardFooter from '@components/popups/PickUserForwardFooter.vue';
import {isPickUserNavigationKey, movePickUserSelection} from '@components/popups/pickUserModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const picker = props.popupProps.pickerController;
const snapshot = shallowRef(picker ? picker.getSnapshot() : {
  mode: 'legacy',
  query: '',
  rows: [],
  selected: [],
  topics: []
});
const languageVersion = ref(0);
const search = ref();
const folderTabsTarget = ref();
const legacyTabs = ref();
let observer;
let unsubscribe;
let previousMode;

const selectedCount = computed(() => picker ? snapshot.value.selected.length :
  props.popupProps.selectedCount || 0);

const title = computed(() => {
  languageVersion.value;
  return snapshot.value.mode === 'topics' ? i18n.t('ChooseTopic') : i18n.t(props.popupProps.titleLangKey);
});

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
  picker.setQuery(typeof value === 'string' ? value : value.currentTarget.value);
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
  for(const row of visibleLegacyRows()) {
    if(!row.hasAttribute('role')) row.setAttribute('role', 'option');
    if(!row.hasAttribute('tabindex')) row.tabIndex = -1;
    row.setAttribute('aria-selected', String(!!row.querySelector('input[type="checkbox"]:checked')));
  }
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

function footerLabel() {
  const button = props.popupProps.footerButtonProps || {};
  return button.langKey ? t(button.langKey) : t('Send');
}

onMounted(() => {
  if(!picker) {
    legacyTabs.value?.append(props.popupProps.tabsContainer);
    observer = new MutationObserver(enhanceLegacyRows);
    observer.observe(legacyTabs.value, {childList: true, subtree: true});
    enhanceLegacyRows();
    props.popupProps.onMounted?.();
    return;
  }
  unsubscribe = picker.subscribe((value) => {
    const shouldFocusSearch = previousMode === undefined ||
      (previousMode === 'topics' && value.mode === 'recipients');
    previousMode = value.mode;
    snapshot.value = value;
    props.popupProps.footer?.controller?.setSelectedPeerIds(value.selected.map(({peerId}) => peerId));
    if(shouldFocusSearch) void nextTick(() => search.value?.focus({preventScroll: true}));
  });
  i18n.subscribe(() => languageVersion.value++, lifecycle);
  void picker.loadMore();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  observer?.disconnect();
  picker?.destroy();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.pick-user-layout(@keydown.capture="handleKeydown")
  .popup-header
    button.popup-close.btn-icon(
      type="button"
      :aria-label="t(snapshot.mode === 'topics' ? 'Back' : 'Close')"
      @click="closeOrBack"
    )
      span.tgico(aria-hidden="true") {{ getIconContent(snapshot.mode === 'topics' ? 'arrow_prev' : 'close') }}
    h2.popup-title {{ title }}
  .popup-body(v-if="picker")
    .popup-forward-search(v-if="snapshot.mode === 'recipients'")
      StandardSearchInput(
        ref="search"
        autofocus
        :model-value="snapshot.query"
        :placeholder="t(popupProps.placeholder || 'Search')"
        :aria-label="t(popupProps.placeholder || 'Search')"
        input-test-id="forward-share-search"
        @update:model-value="onSearch"
      )
    .popup-forward-grid(
      v-if="snapshot.mode === 'recipients'"
      role="listbox"
      aria-multiselectable="true"
      data-testid="forward-share-recipient-list"
      @scroll.passive="onScroll"
    )
      button.popup-forward-recipient(
        v-for="row in snapshot.rows"
        :key="String(row.peerId)"
        type="button"
        role="option"
        :aria-selected="row.selected"
        :data-peer-id="row.peerId"
        :data-testid="`forward-recipient-${row.peerId}`"
        @click="picker.activatePeer(row.peerId)"
      )
        .popup-forward-avatar
          SessionAvatar(:peer-id="row.peerId" :size="64" :middleware="controller.middleware")
          span.popup-forward-selection(v-if="row.selected" aria-hidden="true")
            span.tgico {{ getIconContent('check') }}
        span.popup-forward-recipient-title(:title="row.title") {{ row.title }}
    .popup-forward-folder-target(v-if="popupProps.folderTabs" ref="folderTabsTarget")
      PickUserFolderTabs(
        :adapter="popupProps.folderTabs.adapter"
        :controller="popupProps.folderTabs.controller"
        :target="folderTabsTarget"
      )
    .popup-forward-topics(v-if="snapshot.mode === 'topics'" role="listbox" aria-multiselectable="true" data-testid="forward-topic-list")
      button.popup-forward-topic(
        v-for="topic in snapshot.topics"
        :key="topic.key"
        type="button"
        role="option"
        :aria-selected="isSelectedTopic(topic)"
        :data-testid="`forward-topic-${topic.threadId}`"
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
          :topic="topic"
          :middleware="controller.middleware"
        )
        span.popup-forward-topic-title {{ topic.title }}
        span.popup-forward-selection(v-if="isSelectedTopic(topic)" aria-hidden="true")
          span.tgico {{ getIconContent('check') }}
    .popup-forward-loading(v-if="snapshot.loading" role="status") {{ t('Loading') }}
    .popup-forward-error(v-else-if="snapshot.error" role="alert") {{ t('Error.AnError') }}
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
    button.popup-footer-button.btn-primary(
      v-else=""
      type="button"
      :disabled="popupProps.busy || !selectedCount"
      @click="controller.runDefaultAction($event)"
    ) {{ footerLabel() }}
</template>

<style lang="scss">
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
    align-items: center;
    display: flex;
    flex: 0 0 var(--ds-space-13);
    gap: var(--ds-space-3);
    margin: 0 var(--ds-space-1) var(--ds-space-2);
    padding: 0 var(--ds-space-3-5);
    border-radius: var(--ds-radius-3xl);
    background: var(--input-background-color, var(--surface-color));
    color: var(--secondary-text-color);

    input {
      min-width: 0;
      flex: 1;
      border: 0;
      outline: 0;
      background: transparent;
      color: inherit;
      font: inherit;
    }
  }

  .popup-forward-grid {
    display: grid;
    min-height: 0;
    flex: 1;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    align-content: start;
    gap: var(--ds-space-3) var(--ds-space-2);
    overflow-y: auto;
    padding: var(--ds-space-3) var(--ds-space-1) var(--ds-space-4);
    scrollbar-width: thin;
  }

  .popup-forward-recipient {
    display: grid;
    min-width: 0;
    gap: var(--ds-space-1-5);
    border: 0;
    padding: var(--ds-space-1-5) var(--ds-space-1);
    border-radius: var(--ds-radius-lg);
    background: transparent;
    color: inherit;
    cursor: pointer;
    text-align: center;

    &:hover,
    &:focus-visible,
    &[aria-selected='true'] {
      background: var(--light-filled-secondary-text-color);
    }
  }

  .popup-forward-avatar {
    position: relative;
    display: grid;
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

  .popup-forward-selection {
    position: absolute;
    right: calc(var(--ds-space-0-5) * -1);
    bottom: calc(var(--ds-space-0-5) * -1);
    display: grid;
    place-items: center;
    width: var(--ds-space-5-5);
    height: var(--ds-space-5-5);
    border: var(--ds-border-width-medium) solid var(--surface-color, #202124);
    border-radius: 50%;
    background: var(--primary-color);
    color: #fff;
    font-size: var(--ds-text-xs);
  }

  .popup-forward-recipient-title {
    display: block;
    overflow: hidden;
    font-size: var(--type-secondary-size, var(--ds-text-lg));
    line-height: 1.2;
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

    &:hover,
    &:focus-visible,
    &[aria-selected='true'] {
      background: var(--light-filled-secondary-text-color);
    }

    > .popup-forward-topic-title {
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

  .popup-forward-loading,
  .popup-forward-error {
    padding: var(--ds-space-5);
    text-align: center;
    color: var(--secondary-text-color);
  }

  .popup-forward-error {
    color: var(--danger-color);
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
    padding: var(--ds-space-2-5) var(--ds-space-3) var(--ds-space-3);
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

@media (max-width: 600px) {
  .vue-popup-dialog.popup-forward {
    padding: 0;

    .popup-container {
      width: 100%;
      height: 100dvh;
      max-height: 100dvh;
      border-radius: 0;
    }
  }
}
</style>
