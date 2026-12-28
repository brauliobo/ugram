<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {getIconContent} from '@components/icon';
import {DOWNLOAD_STATUS} from '@lib/downloadsRegistry';
import {
  createDownloadsModel,
  DOWNLOAD_FILTERS,
  formatDownloadStatusText,
  getDownloadProgressPercent
} from '@components/vueTabs/downloadsModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  tab: {type: Object, default: () => ({})},
  navigation: {type: Object, default: () => ({})}
});

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

const model = createDownloadsModel({
  onOpenMessage: (payload) => {
    props.navigation?.openMessage?.(payload);
  }
});

const snapshot = ref(model.getSnapshot());
const unsubscribeModel = model.subscribe((next) => {
  snapshot.value = next;
});

onBeforeUnmount(() => {
  unsubscribeModel();
  model.dispose();
  lifecycle.dispose();
});

const isRTL = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().isRTL;
});

const FILTER_TABS = [
  {id: DOWNLOAD_FILTERS.ALL, label: 'All'},
  {id: DOWNLOAD_FILTERS.ACTIVE, label: 'Active'},
  {id: DOWNLOAD_FILTERS.COMPLETED, label: 'Completed'},
  {id: DOWNLOAD_FILTERS.FAILED, label: 'Failed'}
];

const searchIcon = getIconContent('search');
const documentIcon = getIconContent('document');
const cancelIcon = getIconContent('close');
const retryIcon = getIconContent('rotate_left');
const jumpIcon = getIconContent('message');
const deleteIcon = getIconContent('delete');
const downloadIcon = getIconContent('download');

function getFilterCount(filterId) {
  return snapshot.value.counts[filterId] || 0;
}

function onSearchInput(event) {
  model.setQuery(event.currentTarget.value);
}

function selectFilter(filterId) {
  model.setFilter(filterId);
}

function cancelItem(item) {
  model.cancelDownload(item.id);
}

function retryItem(item) {
  model.retryDownload(item.id);
}

function jumpItem(item) {
  model.jumpToMessage(item);
}

function removeItem(item) {
  model.removeDownload(item.id);
}

function clearCompleted() {
  model.clearCompleted();
}

function isDownloading(item) {
  return item.status === DOWNLOAD_STATUS.DOWNLOADING;
}

function isFailed(item) {
  return item.status === DOWNLOAD_STATUS.FAILED || item.status === DOWNLOAD_STATUS.CANCELED;
}
</script>

<template lang="pug">
div.downloads-tab(data-testid="downloads-tab" :dir="isRTL ? 'rtl' : 'ltr'")
  .downloads-toolbar
    .downloads-search
      span.tgico.downloads-search-icon(aria-hidden="true") {{ searchIcon }}
      input.downloads-search-input(
        type="search"
        :value="snapshot.query"
        placeholder="Filter downloads…"
        aria-label="Filter downloads"
        data-testid="downloads-search-input"
        @input="onSearchInput"
      )
    .downloads-filters(role="tablist" aria-label="Download status filter")
      button.downloads-filter-chip(
        v-for="tabItem in FILTER_TABS"
        :key="tabItem.id"
        type="button"
        role="tab"
        :aria-selected="snapshot.filter === tabItem.id ? 'true' : 'false'"
        :class="{'is-active': snapshot.filter === tabItem.id}"
        :data-testid="'downloads-filter-' + tabItem.id"
        @click="selectFilter(tabItem.id)"
      )
        span {{ tabItem.label }}
        span.downloads-filter-count(v-if="getFilterCount(tabItem.id) > 0") {{ getFilterCount(tabItem.id) }}
    .downloads-toolbar-actions(v-if="snapshot.hasCompleted")
      button.downloads-clear-btn(
        type="button"
        data-testid="downloads-clear-completed"
        @click="clearCompleted"
      ) Clear completed

  .downloads-empty(v-if="snapshot.isEmpty" data-testid="downloads-empty")
    span.tgico.downloads-empty-icon(aria-hidden="true") {{ downloadIcon }}
    .downloads-empty-title No downloads yet
    .downloads-empty-subtitle Files you save or download from chats will appear here.

  .downloads-list(v-else data-testid="downloads-list")
    .downloads-item(
      v-for="item in snapshot.items"
      :key="item.id"
      :class="{'is-failed': isFailed(item), 'is-active': isDownloading(item)}"
      :data-testid="'downloads-item-' + item.id"
    )
      .downloads-item-icon
        span.tgico(aria-hidden="true") {{ documentIcon }}
      .downloads-item-body
        .downloads-item-name(:title="item.displayName") {{ item.displayName }}
        .downloads-item-meta {{ formatDownloadStatusText(item) }}
        .downloads-progress-track(v-if="isDownloading(item)")
          .downloads-progress-fill(:style="{width: getDownloadProgressPercent(item) + '%'}")
      .downloads-item-actions
        button.downloads-action-btn(
          v-if="item.canCancel"
          type="button"
          title="Cancel download"
          aria-label="Cancel download"
          @click="cancelItem(item)"
        )
          span.tgico(aria-hidden="true") {{ cancelIcon }}
        button.downloads-action-btn(
          v-if="item.canRetry"
          type="button"
          title="Retry download"
          aria-label="Retry download"
          @click="retryItem(item)"
        )
          span.tgico(aria-hidden="true") {{ retryIcon }}
        button.downloads-action-btn(
          v-if="item.peerId !== undefined && item.peerId !== null"
          type="button"
          title="Show in chat"
          aria-label="Show in chat"
          @click="jumpItem(item)"
        )
          span.tgico(aria-hidden="true") {{ jumpIcon }}
        button.downloads-action-btn(
          v-if="!isDownloading(item)"
          type="button"
          title="Remove from list"
          aria-label="Remove from list"
          @click="removeItem(item)"
        )
          span.tgico(aria-hidden="true") {{ deleteIcon }}
</template>

<style scoped>
.downloads-tab {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-3, 12px);
  padding: var(--spacing-3, 12px);
  color: var(--primary-text-color);
}

.downloads-toolbar {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2, 8px);
}

.downloads-search {
  display: flex;
  align-items: center;
  gap: var(--spacing-2, 8px);
  padding: 0 var(--spacing-3, 12px);
  height: 38px;
  border-radius: 10px;
  background: var(--input-search-background-color, var(--light-secondary-text-color));
  border: 1px solid var(--border-color);
}

.downloads-search-icon {
  color: var(--secondary-text-color);
  font-size: var(--type-body-size, 15px);
}

.downloads-search-input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--primary-text-color);
  font-size: var(--type-body-size, 14px);
}

.downloads-search-input::placeholder {
  color: var(--secondary-text-color);
}

.downloads-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-1, 6px);
}

.downloads-filter-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--spacing-1, 4px);
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--border-color);
  background: var(--surface-color);
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size, 12px);
  font-weight: var(--font-weight-bold, 500);
  cursor: pointer;
}

.downloads-filter-chip.is-active {
  background: var(--primary-color);
  border-color: var(--primary-color);
  color: var(--surface-color);
}

.downloads-filter-count {
  opacity: 0.85;
}

.downloads-toolbar-actions {
  display: flex;
  justify-content: flex-end;
}

.downloads-clear-btn {
  border: 0;
  background: transparent;
  color: var(--primary-color);
  font-size: var(--type-caption-size, 13px);
  font-weight: var(--font-weight-bold, 500);
  padding: 4px 6px;
  border-radius: 6px;
  cursor: pointer;
}

.downloads-clear-btn:hover {
  background: var(--light-secondary-text-color);
}

.downloads-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: var(--spacing-2, 8px);
  padding: var(--spacing-6, 36px) var(--spacing-4, 16px);
  color: var(--secondary-text-color);
}

.downloads-empty-icon {
  font-size: 40px;
  opacity: 0.6;
}

.downloads-empty-title {
  color: var(--primary-text-color);
  font-size: var(--type-body-size, 15px);
  font-weight: var(--font-weight-bold, 500);
}

.downloads-empty-subtitle {
  font-size: var(--type-caption-size, 13px);
  max-width: 240px;
}

.downloads-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2, 8px);
}

.downloads-item {
  display: flex;
  align-items: center;
  gap: var(--spacing-3, 10px);
  padding: var(--spacing-2, 10px) var(--spacing-3, 12px);
  border-radius: 12px;
  background: var(--surface-color);
  border: 1px solid var(--border-color);
}

.downloads-item-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  flex-shrink: 0;
  background: var(--light-secondary-text-color);
  color: var(--primary-color);
  font-size: 20px;
}

.downloads-item.is-failed .downloads-item-icon {
  color: var(--danger-color);
}

.downloads-item-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.downloads-item-name {
  font-size: var(--type-body-size, 14px);
  font-weight: var(--font-weight-bold, 500);
  color: var(--primary-text-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.downloads-item-meta {
  font-size: var(--type-caption-size, 12px);
  color: var(--secondary-text-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.downloads-item.is-failed .downloads-item-meta {
  color: var(--danger-color);
}

.downloads-progress-track {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: var(--light-secondary-text-color);
  overflow: hidden;
  margin-top: 2px;
}

.downloads-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--primary-color);
  transition: width 120ms ease-out;
}

.downloads-item-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.downloads-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 0;
  background: transparent;
  color: var(--secondary-text-color);
  cursor: pointer;
}

.downloads-action-btn:hover {
  background: var(--light-secondary-text-color);
  color: var(--primary-text-color);
}
</style>
