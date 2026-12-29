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
import DsTogglePill from '@/vue/common/DsTogglePill.vue';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';

const props = defineProps({
  tab: {type: Object, default: () => ({})},
  navigation: {type: Object, default: () => ({})},
  registry: {type: Object, default: undefined},
  nativeApi: {type: Object, default: undefined}
});

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

const modelOptions = {
  onOpenMessage: (payload) => {
    props.navigation?.openMessage?.(payload);
  },
  onFallbackDownload: props.navigation?.downloadFallback
};
if(props.registry !== undefined) {
  modelOptions.registry = props.registry;
}
if(props.nativeApi !== undefined) {
  modelOptions.nativeApi = props.nativeApi;
}

const model = createDownloadsModel(modelOptions);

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

const documentIcon = getIconContent('document');
const cancelIcon = getIconContent('close');
const retryIcon = getIconContent('rotate_left');
const jumpIcon = getIconContent('message');
const deleteIcon = getIconContent('delete');
const downloadIcon = getIconContent('download');
const folderIcon = getIconContent('folder');
const openIcon = getIconContent('eye');

function getFilterCount(filterId) {
  return snapshot.value.counts[filterId] || 0;
}

function onSearchInput(value) {
  model.setQuery(typeof value === 'string' ? value : value.currentTarget.value);
}

function selectFilter(filterId) {
  model.setFilter(filterId);
}

function chooseFolder() {
  void model.chooseDownloadsDir();
}

function openItem(item) {
  void model.openDownload(item);
}

function showInFolderItem(item) {
  void model.showDownloadInFolder(item);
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

function isCompleted(item) {
  return item.status === DOWNLOAD_STATUS.COMPLETED;
}

function isFailed(item) {
  return item.status === DOWNLOAD_STATUS.FAILED || item.status === DOWNLOAD_STATUS.CANCELED;
}

function canOpenCompleted(item) {
  if(!isCompleted(item)) {
    return false;
  }
  return Boolean(
    (item.filePath && snapshot.value.canOpenFile) ||
    (item.peerId !== undefined && item.peerId !== null) ||
    props.navigation?.downloadFallback ||
    item.canRetry
  );
}

function canShowCompletedInFolder(item) {
  if(!isCompleted(item)) {
    return false;
  }
  return Boolean(
    (item.filePath && snapshot.value.canShowInFolder) ||
    (item.peerId !== undefined && item.peerId !== null) ||
    props.navigation?.downloadFallback
  );
}
</script>

<template lang="pug">
div.downloads-tab(data-testid="downloads-tab" :dir="isRTL ? 'rtl' : 'ltr'")
  .downloads-folder-bar(
    v-if="snapshot.canChooseFolder || snapshot.downloadsDir"
    data-testid="downloads-folder-bar"
  )
    .downloads-folder-info
      span.tgico.downloads-folder-icon(aria-hidden="true") {{ folderIcon }}
      .downloads-folder-text
        .downloads-folder-label Downloads folder
        .downloads-folder-path(
          :title="snapshot.downloadsDir"
          data-testid="downloads-folder-path"
        ) {{ snapshot.downloadsDir || 'Default Downloads' }}
    button.downloads-folder-btn(
      v-if="snapshot.canChooseFolder"
      type="button"
      data-testid="downloads-change-folder"
      @click="chooseFolder"
    ) Change Folder

  .downloads-toolbar
    .downloads-search
      StandardSearchInput(
        :model-value="snapshot.query"
        placeholder="Filter downloads…"
        aria-label="Filter downloads"
        input-test-id="downloads-search-input"
        @update:model-value="onSearchInput"
      )
    .downloads-filters(role="tablist" aria-label="Download status filter")
      DsTogglePill(
        v-for="tabItem in FILTER_TABS"
        :key="tabItem.id"
        role="tab"
        variant="surface"
        :active="snapshot.filter === tabItem.id"
        :aria-selected="snapshot.filter === tabItem.id ? 'true' : 'false'"
        :test-id="'downloads-filter-' + tabItem.id"
        :label="tabItem.label"
        @click="selectFilter(tabItem.id)"
      )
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
        .downloads-item-name(:title="item.filePath || item.displayName") {{ item.displayName }}
        .downloads-item-meta {{ formatDownloadStatusText(item) }}
        .downloads-progress-track(v-if="isDownloading(item)")
          .downloads-progress-fill(:style="{width: getDownloadProgressPercent(item) + '%'}")
      .downloads-item-actions
        button.downloads-action-btn(
          v-if="canOpenCompleted(item)"
          type="button"
          title="Open"
          aria-label="Open"
          data-testid="downloads-open-btn"
          @click="openItem(item)"
        )
          span.tgico(aria-hidden="true") {{ openIcon }}
        button.downloads-action-btn(
          v-if="canShowCompletedInFolder(item)"
          type="button"
          title="Show in folder"
          aria-label="Show in folder"
          data-testid="downloads-show-in-folder-btn"
          @click="showInFolderItem(item)"
        )
          span.tgico(aria-hidden="true") {{ folderIcon }}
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
          data-testid="downloads-show-in-chat-btn"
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
  gap: var(--ds-space-3);
  padding: var(--ds-space-3);
  color: var(--ds-text-primary);
}

.downloads-folder-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  padding: var(--ds-space-2-5) var(--ds-space-3);
  border-radius: var(--ds-radius-lg);
  background: var(--ds-surface-elevated);
  border: var(--ds-space-px) solid var(--ds-border-default);
}

.downloads-folder-info {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  flex: 1;
  min-width: var(--ds-space-0);
}

.downloads-folder-icon {
  color: var(--ds-accent-telegram);
  font-size: var(--ds-text-xl);
  flex-shrink: 0;
}

.downloads-folder-text {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
  min-width: var(--ds-space-0);
  flex: 1;
}

.downloads-folder-label {
  font-size: var(--ds-text-xs);
  color: var(--ds-text-secondary);
  font-weight: var(--ds-weight-medium);
}

.downloads-folder-path {
  font-size: var(--ds-text-sm);
  color: var(--ds-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.downloads-folder-btn {
  flex-shrink: 0;
  border: var(--ds-space-px) solid var(--ds-border-default);
  background: var(--ds-surface-base);
  color: var(--ds-accent-telegram);
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
  padding: var(--ds-space-1-5) var(--ds-space-2-5);
  border-radius: var(--ds-radius-md);
  cursor: pointer;
}

.downloads-folder-btn:hover {
  background: var(--ds-surface-hover);
}

.downloads-toolbar {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
}

.downloads-search {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  padding: var(--ds-space-0) var(--ds-space-3);
  height: var(--ds-bar-height);
  border-radius: var(--ds-radius-lg);
  background: var(--input-search-background-color, var(--ds-surface-base));
  border: var(--ds-space-px) solid var(--ds-border-default);
}

.downloads-search-icon {
  color: var(--ds-text-secondary);
  font-size: var(--ds-text-md);
}

.downloads-search-input {
  flex: 1;
  min-width: var(--ds-space-0);
  border: var(--ds-space-0);
  outline: 0;
  background: transparent;
  color: var(--ds-text-primary);
  font-size: var(--ds-text-base);
}

.downloads-search-input::placeholder {
  color: var(--ds-text-secondary);
}

.downloads-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-space-1-5);
}

.downloads-filter-count {
  opacity: var(--ds-opacity-muted);
}

.downloads-toolbar-actions {
  display: flex;
  justify-content: flex-end;
}

.downloads-clear-btn {
  border: var(--ds-space-0);
  background: transparent;
  color: var(--ds-accent-telegram);
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
  padding: var(--ds-space-1) var(--ds-space-1-5);
  border-radius: var(--ds-radius-sm);
  cursor: pointer;
}

.downloads-clear-btn:hover {
  background: var(--ds-surface-hover);
}

.downloads-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: var(--ds-space-2);
  padding: var(--ds-space-8) var(--ds-space-4);
  color: var(--ds-text-secondary);
}

.downloads-empty-icon {
  font-size: var(--ds-text-5xl);
  opacity: var(--ds-opacity-muted);
}

.downloads-empty-title {
  color: var(--ds-text-primary);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-medium);
}

.downloads-empty-subtitle {
  font-size: var(--ds-text-sm);
  max-width: var(--ds-size-240);
}

.downloads-list {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
}

.downloads-item {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2-5);
  padding: var(--ds-space-2-5) var(--ds-space-3);
  border-radius: var(--ds-radius-lg);
  background: var(--ds-surface-elevated);
  border: var(--ds-space-px) solid var(--ds-border-default);
}

.downloads-item-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-bar-height);
  height: var(--ds-bar-height);
  border-radius: var(--ds-radius-md);
  flex-shrink: 0;
  background: var(--ds-surface-hover);
  color: var(--ds-accent-telegram);
  font-size: var(--ds-text-xl);
}

.downloads-item.is-failed .downloads-item-icon {
  color: var(--ds-danger);
}

.downloads-item-body {
  flex: 1;
  min-width: var(--ds-space-0);
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
}

.downloads-item-name {
  font-size: var(--ds-text-base);
  font-weight: var(--ds-weight-medium);
  color: var(--ds-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.downloads-item-meta {
  font-size: var(--ds-text-xs);
  color: var(--ds-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.downloads-item.is-failed .downloads-item-meta {
  color: var(--ds-danger);
}

.downloads-progress-track {
  width: 100%;
  height: var(--ds-space-1);
  border-radius: var(--ds-radius-pill);
  background: var(--ds-surface-hover);
  overflow: hidden;
  margin-top: var(--ds-space-0-5);
}

.downloads-progress-fill {
  height: 100%;
  border-radius: var(--ds-radius-pill);
  background: var(--ds-accent-telegram);
  transition: width var(--ds-duration-fast) var(--ds-ease-standard);
}

.downloads-item-actions {
  display: flex;
  align-items: center;
  gap: var(--ds-space-1);
  flex-shrink: 0;
}

.downloads-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-control-lg);
  height: var(--ds-control-lg);
  border-radius: var(--ds-radius-pill);
  border: var(--ds-space-0);
  background: transparent;
  color: var(--ds-text-secondary);
  cursor: pointer;
}

.downloads-action-btn:hover {
  background: var(--ds-surface-hover);
  color: var(--ds-text-primary);
}
</style>
