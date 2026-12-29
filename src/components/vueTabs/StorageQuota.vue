<script setup>
import {computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef} from 'vue';
import {DURATION_LANG_KEYS} from '@components/wrappers/wrapDuration';
import apiManagerProxy from '@lib/apiManagerProxy';
import DsButton from '@/vue/common/DsButton.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import {cacheTimeOptions, formatCacheSize, getCacheSizeOptions, getInitialCacheSizeIdx, getInitialCacheTimeIdx} from '@components/vueTabs/storageQuotaModel';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter} from '@/vue/adapters';
import {createStorageQuotaController} from '@/vue/settings/storageQuotaController';

const props = defineProps({
  controlsRef: {type: Function, required: false},
  settingsAdapter: {type: Object, default: undefined},
  i18nAdapter: {type: Object, default: undefined},
  controller: {type: Object, default: undefined},
  confirm: {type: Function, default: undefined}
});
const settingsAdapter = props.settingsAdapter || createAppSettingsAdapter();
const i18nAdapter = props.i18nAdapter || createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const cacheSizeOptions = getCacheSizeOptions();
const cacheTimeIdx = ref(0);
const cacheSizeIdx = ref(0);
const quotaState = shallowRef({
  cachedFilesSizes: {status: 'loading'},
  cachedVideoStreamChunksSize: {status: 'loading'}
});
const pending = reactive({cachedFiles: false, streamChunks: false, all: false});

settingsAdapter.subscribe(({settings: nextSettings}) => {
  settings.value = nextSettings;
}, lifecycle);
i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

const controller = props.controller || createStorageQuotaController({
  confirm: async(args) => {
    if(props.confirm) return props.confirm(args);
    try {
      const {default: confirmationPopup} = await import('@components/confirmationPopup');
      await confirmationPopup({...args, button: {langKey: 'StorageQuota.Clear'}});
      return true;
    } catch{
      return false;
    }
  },
  clearCacheStoragesByNames: (names) => apiManagerProxy.clearCacheStoragesByNames(names)
});
const unsubscribeQuota = controller.subscribe((nextState) => {
  quotaState.value = nextState;
});
const isRTL = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().isRTL;
});
const cacheTimeProgress = computed(() => cacheTimeOptions.length > 1 ? cacheTimeIdx.value / (cacheTimeOptions.length - 1) * 100 : 0);
const cacheSizeProgress = computed(() => cacheSizeOptions.length > 1 ? cacheSizeIdx.value / (cacheSizeOptions.length - 1) * 100 : 0);

function getCacheTimeLabel(index) {
  const option = cacheTimeOptions[index] || cacheTimeOptions[0];
  return i18nAdapter.t(DURATION_LANG_KEYS[option.type], [option.duration]);
}

function getCacheSizeLabel(index) {
  const value = cacheSizeOptions[index] ?? cacheSizeOptions[cacheSizeOptions.length - 1];
  return value ? formatCacheSize(value) : t('StorageQuota.CacheSizeLimitAuto');
}

function getSizeText(status, value) {
  if(status === 'loading') return t('Loading');
  if(status === 'error') return t('StorageQuota.FailedToCalculate');
  return formatCacheSize(value || 0);
}

function getFilesCategorySize(category) {
  return quotaState.value.cachedFilesSizes.value?.collectedSizeByTypes[category];
}

function setCacheTimeIndex(event) {
  cacheTimeIdx.value = event.currentTarget.valueAsNumber;
}

function setCacheSizeIndex(event) {
  cacheSizeIdx.value = event.currentTarget.valueAsNumber;
}

async function saveCacheSettings() {
  const cacheTTL = cacheTimeOptions[cacheTimeIdx.value]?.value;
  const cacheSize = cacheSizeOptions[cacheSizeIdx.value];
  await Promise.all([
    cacheTTL !== undefined && cacheTTL !== settings.value.cacheTTL ? settingsAdapter.set('cacheTTL', cacheTTL) : Promise.resolve(),
    cacheSize !== undefined && cacheSize !== settings.value.cacheSize ? settingsAdapter.set('cacheSize', cacheSize) : Promise.resolve()
  ]);
}

async function clearCachedFiles() {
  if(pending.cachedFiles) return;
  pending.cachedFiles = true;
  try {
    await controller.clearCachedFiles();
  } finally {
    pending.cachedFiles = false;
  }
}

async function clearCachedStreamChunks() {
  if(pending.streamChunks) return;
  pending.streamChunks = true;
  try {
    await controller.clearCachedVideoStreamChunks();
  } finally {
    pending.streamChunks = false;
  }
}

async function clearAllCachedData() {
  if(pending.all) return;
  pending.all = true;
  try {
    await controller.clearAllCachedData();
  } finally {
    pending.all = false;
  }
}

onMounted(() => {
  cacheTimeIdx.value = getInitialCacheTimeIdx(settings.value.cacheTTL);
  cacheSizeIdx.value = getInitialCacheSizeIdx(settings.value.cacheSize, cacheSizeOptions);
  props.controlsRef?.({save: saveCacheSettings});
  void controller.load();
});

onBeforeUnmount(() => {
  void saveCacheSettings();
  unsubscribeQuota();
  controller.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsStack.storage-quota-settings(gap="sm" data-testid="data-storage-storage-quota" :dir="isRTL ? 'rtl' : 'ltr'")
  DsSection(:title="t('StorageQuota.Title')" :caption="t('StorageQuota.Caption')" variant="card" gap="sm")
    .row.row-grid(data-testid="storage-quota-cached-files")
      .row-title-row.row-row
        .row-title {{ t('StorageQuota.CachedFiles') }}
      .row-subtitle {{ getSizeText(quotaState.cachedFilesSizes.status, quotaState.cachedFilesSizes.value?.totalSize) }}
      .row-right
        DsButton.storage-quota-clear-btn(
          variant="ghost"
          size="sm"
          :disabled="pending.cachedFiles"
          test-id="storage-quota-clear-files"
          @click="clearCachedFiles"
        ) {{ t('StorageQuota.Clear') }}
    DsRow(
      icon="image"
      :title="t('StorageQuota.Images')"
      :subtitle="getSizeText(quotaState.cachedFilesSizes.status, getFilesCategorySize('images'))"
      test-id="storage-quota-images"
    )
    DsRow(
      icon="play"
      :title="t('StorageQuota.VideoFiles')"
      :subtitle="getSizeText(quotaState.cachedFilesSizes.status, getFilesCategorySize('videos'))"
      test-id="storage-quota-videos"
    )
    DsRow(
      icon="stickers_face"
      :title="t('StorageQuota.StickersEmoji')"
      :subtitle="getSizeText(quotaState.cachedFilesSizes.status, getFilesCategorySize('stickers'))"
      test-id="storage-quota-stickers"
    )
    DsRow(
      icon="limit_file"
      :title="t('StorageQuota.Other')"
      :subtitle="getSizeText(quotaState.cachedFilesSizes.status, getFilesCategorySize('other'))"
      test-id="storage-quota-other"
    )
    .storage-quota-space
    .row.row-grid(data-testid="storage-quota-stream-chunks")
      .row-title-row.row-row
        .row-title {{ t('StorageQuota.CachedStreamChunks') }}
      .row-subtitle {{ getSizeText(quotaState.cachedVideoStreamChunksSize.status, quotaState.cachedVideoStreamChunksSize.value) }}
      .row-right
        DsButton.storage-quota-clear-btn(
          variant="ghost"
          size="sm"
          :disabled="pending.streamChunks"
          test-id="storage-quota-clear-stream-chunks"
          @click="clearCachedStreamChunks"
        ) {{ t('StorageQuota.Clear') }}
    .storage-quota-space
    .range-setting-selector(data-testid="storage-quota-ttl")
      .range-setting-selector-details
        .range-setting-selector-name {{ t('StorageQuota.ClearCacheOlderThan') }}
        .range-setting-selector-value {{ getCacheTimeLabel(cacheTimeIdx) }}
      .progress-line
        .progress-line__filled(:style="{width: cacheTimeProgress + '%'}")
        input.progress-line__seek(
          type="range"
          min="0"
          :max="cacheTimeOptions.length - 1"
          step="1"
          :value="cacheTimeIdx"
          data-testid="storage-quota-ttl-input"
          :aria-label="t('StorageQuota.ClearCacheOlderThan')"
          @input="setCacheTimeIndex"
        )
    .range-setting-selector(data-testid="storage-quota-size")
      .range-setting-selector-details
        .range-setting-selector-name {{ t('StorageQuota.CacheSizeLimit') }}
        .range-setting-selector-value {{ getCacheSizeLabel(cacheSizeIdx) }}
      .progress-line
        .progress-line__filled(:style="{width: cacheSizeProgress + '%'}")
        input.progress-line__seek(
          type="range"
          min="0"
          :max="cacheSizeOptions.length - 1"
          step="1"
          :value="cacheSizeIdx"
          data-testid="storage-quota-size-input"
          :aria-label="t('StorageQuota.CacheSizeLimit')"
          @input="setCacheSizeIndex"
        )
    .storage-quota-space
    DsButton(
      variant="ghost"
      size="md"
      icon="delete"
      full-width
      :disabled="pending.all"
      test-id="storage-quota-clear-all"
      @click="clearAllCachedData"
    ) {{ t('StorageQuota.ClearAll') }}
</template>

<style scoped>
.storage-quota-clear-btn {
  font-weight: var(--font-weight-bold);
}

.storage-quota-space {
  padding-top: var(--ds-space-2);
}
</style>
