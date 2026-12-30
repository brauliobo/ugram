<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {getIconContent} from '@components/icon';
import rootScope from '@lib/rootScope';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';
import PrivateSearchMessageRow from '@components/vueTabs/PrivateSearchMessageRow.vue';
import {createPrivateSearchActions} from '@components/vueTabs/privateSearchActions';
import {
  createPrivateSearchController,
  getPrivateSearchQuery,
  getPrivateSearchResultId,
  getPrivateSearchThreadId
} from '@components/vueTabs/privateSearchModel';
import {isAppOffline, subscribeConnectivity} from '@/ugram/storage/localHistorySyncer';

const props = defineProps({
  actions: {type: Object, required: false},
  avatarControllerFactory: {type: Function, required: false},
  debounceMs: {type: Number, required: false},
  managers: {type: Object, required: false},
  peersAdapter: {type: Object, required: false},
  payload: {type: Object, required: true},
  tab: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const messagesManager = props.managers?.messagesManager || managerAccess.get('appMessagesManager');
const actions = props.actions || createPrivateSearchActions();
const middleware = props.tab.middleware || props.tab.middlewareHelper.get();
const input = shallowRef();
const resultsContainer = shallowRef();
const languageVersion = ref(0);
const selectedIndex = ref(-1);
const isOffline = ref(isAppOffline());
const snapshot = shallowRef({
  count: 0,
  done: false,
  error: undefined,
  loading: false,
  loadingMore: false,
  query: getPrivateSearchQuery(props.payload),
  results: [],
  settledQuery: ''
});
let controller;
let unsubscribe;
let unsubscribeConnectivity;

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const statusText = computed(() => {
  if(snapshot.value.loading)
    return t('Loading');
  if(snapshot.value.error)
    return t('Error.AnError');
  const trimmed = snapshot.value.query.trim();
  if(!trimmed)
    return t('Chat.Search.PrivateSearch');
  if(snapshot.value.settledQuery !== trimmed) {
    return snapshot.value.count ?
      t('Chat.Search.MessagesFound', [snapshot.value.count]) :
      t('Loading');
  }
  return t(
    snapshot.value.count ? 'Chat.Search.MessagesFound' : 'Chat.Search.NoMessagesFound',
    snapshot.value.count ? [snapshot.value.count] : undefined
  );
});
const activeDescendant = computed(() => {
  const row = snapshot.value.results[selectedIndex.value];
  return row ? getPrivateSearchResultId(row) : undefined;
});

function setQuery(value) {
  selectedIndex.value = -1;
  controller.setQuery(typeof value === 'string' ? value : value.target.value);
}

function openResult(row) {
  void actions.openMessage(row, snapshot.value.query);
}

async function focusSelected() {
  await nextTick();
  const row = snapshot.value.results[selectedIndex.value];
  if(!row)
    return;
  document.getElementById(getPrivateSearchResultId(row))?.scrollIntoView({block: 'nearest'});
}

function onSearchKeydown(event) {
  const count = snapshot.value.results.length;
  if(event.key === 'ArrowDown' && count) {
    event.preventDefault();
    selectedIndex.value = (selectedIndex.value + 1 + count) % count;
    void focusSelected();
  }
  else if(event.key === 'ArrowUp' && count) {
    event.preventDefault();
    selectedIndex.value = selectedIndex.value <= 0 ? count - 1 : selectedIndex.value - 1;
    void focusSelected();
  }
  else if(event.key === 'Enter' && selectedIndex.value >= 0) {
    event.preventDefault();
    openResult(snapshot.value.results[selectedIndex.value]);
  }
  else if(event.key === 'Escape') {
    event.preventDefault();
    if(snapshot.value.query) {
      selectedIndex.value = -1;
      controller.setQuery('');
    }
    else {
      props.tab.close();
    }
  }
}

function onScroll(event) {
  const element = event.currentTarget;
  if(element.scrollHeight - element.scrollTop - element.clientHeight < 160)
    void controller.loadMore();
}

function pickDate() {
  if(props.payload.onDatePick)
    actions.openDatePicker(props.payload.onDatePick);
}

function initialize() {
  controller = createPrivateSearchController({
    messagesManager,
    peerId: props.payload.peerId,
    threadId: getPrivateSearchThreadId(props.payload),
    query: getPrivateSearchQuery(props.payload),
    debounceMs: props.debounceMs,
    fromSavedDialog: props.payload.peerId === rootScope.myId && !!getPrivateSearchThreadId(props.payload),
    resolveMessage: (peerId, mid) => messagesManager.getMessageByPeer(peerId, mid),
    onError: (error) => console.error('private search error', error)
  });
  unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
  controller.start();
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
watch(() => snapshot.value.results.length, (length) => {
  if(selectedIndex.value >= length)
    selectedIndex.value = length - 1;
});
onMounted(() => {
  props.tab.container.id = 'search-private-container';
  props.tab.container.classList.add('private-search-container');
  initialize();
  isOffline.value = isAppOffline();
  unsubscribeConnectivity = subscribeConnectivity(({offline, transitionedOnline}) => {
    isOffline.value = offline;
    if(transitionedOnline && snapshot.value.query.trim()) {
      controller?.setQuery(snapshot.value.query, {immediate: true});
    }
  });
  void actions.openSidebar();
  void nextTick(() => input.value?.focus());
});
onBeforeUnmount(() => {
  unsubscribeConnectivity?.();
  unsubscribeConnectivity = undefined;
  unsubscribe?.();
  unsubscribe = undefined;
  controller?.dispose();
  controller = undefined;
  props.tab.container.classList.remove('private-search-container');
  props.tab.container.removeAttribute('id');
  lifecycle.dispose();
});
</script>

<template lang="pug">
.private-search-tab(data-testid="private-search-tab")
  Teleport(:to="props.tab.title")
    .private-search-header-field
      StandardSearchInput(
        ref="input"
        :model-value="snapshot.query"
        enterkeyhint="search"
        input-test-id="private-search-input"
        clear-test-id="private-search-clear"
        :placeholder="t('Search')"
        :aria-label="t('Search')"
        :clear-label="t('Clear')"
        :aria-activedescendant="activeDescendant"
        aria-controls="private-search-results"
        aria-autocomplete="list"
        @update:model-value="setQuery"
        @keydown="onSearchKeydown"
      )
  Teleport(:to="props.tab.header")
    button.sidebar-header-right.private-search-date(
      v-if="payload.onDatePick"
      type="button"
      data-testid="private-search-date"
      :aria-label="t('Calendar')"
      @click="pickDate"
    )
      span.tgico(aria-hidden="true") {{ getIconContent('calendar') }}
  .private-search-scroll(ref="resultsContainer" @scroll.passive="onScroll")
    .ugram-offline-search-badge(
      v-if="isOffline && snapshot.query.trim()"
      role="status"
      data-testid="private-search-offline-badge"
    )
      span.ugram-offline-status-dot(aria-hidden="true")
      span {{ t('Ugram.Offline.SearchingLocalHistory') }}
    .private-search-status(role="status" aria-live="polite") {{ statusText }}
    .private-search-results(
      id="private-search-results"
      role="listbox"
      :aria-busy="snapshot.loading || snapshot.loadingMore"
      :aria-label="t('Chat.Search.PrivateSearch')"
    )
      PrivateSearchMessageRow(
        v-for="(row, index) in snapshot.results"
        :key="row.id"
        :row="row"
        :query="snapshot.query"
        :selected="selectedIndex === index"
        :middleware="middleware"
        :avatar-controller-factory="avatarControllerFactory"
        :peers-adapter="peersAdapter"
        @open="openResult"
      )
    button.private-search-retry.btn-primary(
      v-if="snapshot.error"
      type="button"
      data-testid="private-search-retry"
      @click="controller.retry()"
    ) {{ t('Retry') }}
    .private-search-progress(v-if="snapshot.loadingMore" role="status") {{ t('Loading') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.private-search-tab,
.private-search-scroll {
  min-height: 100%;
}

.private-search-tab {
  display: grid;
}

.private-search-header-field {
  display: flex;
  width: 100%;
  min-width: 0;
  height: var(--ds-space-10);
  align-items: center;
  gap: var(--ds-space-2-5);
  padding-inline: var(--ds-space-3-5);
  border-radius: var(--ds-radius-2xl);
  background: var(--surface-color, var(--ds-gray-12));
}

.private-search-icon,
.private-search-clear {
  flex: 0 0 auto;
  color: var(--secondary-text-color);
}

.private-search-input {
  min-width: 0;
  flex: 1 1 auto;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--primary-text-color);
  font: inherit;
}

.private-search-clear,
.private-search-date {
  display: grid;
  border: 0;
  background: transparent;
  place-items: center;
}

.private-search-clear {
  width: var(--ds-space-7);
  height: var(--ds-space-7);
  padding: 0;
}

.private-search-date {
  width: var(--ds-space-11);
  height: var(--ds-space-11);
  border-radius: var(--ds-radius-round);
  color: var(--secondary-text-color);
}

.private-search-scroll {
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: var(--ds-space-2-5);
}

.private-search-status,
.private-search-progress {
  padding: var(--ds-space-2-5) var(--ds-space-3);
  color: var(--secondary-text-color);
  font-size: var(--font-size-14, var(--ds-text-md));
}

.private-search-results {
  display: grid;
  gap: var(--ds-space-1);
}

.private-search-retry {
  display: block;
  margin: var(--ds-space-4) auto;
}

@media (max-width: bp.$mobile-max) {
  .private-search-scroll {
    padding-inline: var(--ds-space-2);
  }

  .private-search-header-field {
    height: var(--ds-space-11);
  }
}
</style>
