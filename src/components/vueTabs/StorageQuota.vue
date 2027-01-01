<script setup>
import {computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef} from 'vue';
import {DURATION_LANG_KEYS} from '@components/wrappers/wrapDuration';
import Button from '@/vue/common/buttons/Button.vue';
import Row from '@/vue/common/layout/Row.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import {cacheTimeOptions, formatCacheSize, getCacheSizeOptions, getInitialCacheSizeIdx, getInitialCacheTimeIdx} from '@components/vueTabs/storageQuotaModel';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter} from '@/vue/adapters';
import {createStorageQuotaController} from '@/vue/settings/storageQuotaController';
import host from '@/host';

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
const changed = new Set();
const moving = ref(false);
const moveStatus = ref('');

async function changeFolder() {
  moving.value = true;
  moveStatus.value = '';
  try {
    await controller.changeFolder((done, total) => {
      moveStatus.value = done + ' / ' + total;
    });
    moveStatus.value = '';
  } catch(error) {
    console.error(error);
    moveStatus.value = t('StorageQuota.MoveFailed');
  } finally {
    moving.value = false;
  }
}
const quotaState = shallowRef({
  cachedFilesSizes: {status: 'loading'},
  cachedVideoStreamChunksSize: {status: 'loading'}
});
const categories = {
  images:   'Images',
  videos:   'VideoFiles',
  files:    'Files',
  music:    'Music',
  voice:    'Voice',
  stickers: 'StickersEmoji',
  other:    'Other'
};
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
  clearCacheStoragesByNames: (names) => host.caches.clearByNames(names)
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
  if(!option.value) return t('Never');
  return i18nAdapter.t(DURATION_LANG_KEYS[option.type], [option.duration]);
}

function getCacheSizeLabel(index) {
  const value = cacheSizeOptions[index] ?? cacheSizeOptions[cacheSizeOptions.length - 1];
  return value > 0 ? formatCacheSize(value) : t('StorageQuota.Unlimited');
}

function getSizeText(status, value) {
  if(status === 'loading') return t('Loading');
  if(status === 'error') return t('StorageQuota.FailedToCalculate');
  return formatCacheSize(value || 0);
}

function getFilesSize() {
  const stats = quotaState.value.cachedFilesSizes.value;
  return stats && stats.totalSize - stats.streamSize;
}

function getFilesCategorySize(category) {
  return quotaState.value.cachedFilesSizes.value?.collectedSizeByTypes[category];
}

function setCacheTimeIndex(event) {
  changed.add('cacheTTL');
  cacheTimeIdx.value = event.currentTarget.valueAsNumber;
}

function setCacheSizeIndex(event) {
  changed.add('cacheSize');
  cacheSizeIdx.value = event.currentTarget.valueAsNumber;
}

async function saveCacheSettings() {
  if(!changed.size) return;
  const values = {
    cacheTTL:  cacheTimeOptions[cacheTimeIdx.value].value,
    cacheSize: cacheSizeOptions[cacheSizeIdx.value]
  };
  const keys = [...changed];
  changed.clear();
  await Promise.all(keys.map(key => settingsAdapter.set(key, values[key])));
  await controller.load();
}

async function clearCachedFiles(category) {
  if(pending.cachedFiles) return;
  pending.cachedFiles = true;
  try {
    await controller.clearCachedFiles(category);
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
Stack.storage-quota-settings(gap="sm" data-testid="data-storage-storage-quota" :dir="isRTL ? 'rtl' : 'ltr'")
  Section(:title="t('StorageQuota.Title')" :caption="t('StorageQuota.Caption')" variant="card" gap="sm")
    Row(:title="t('StorageQuota.Total')" :subtitle="getSizeText(quotaState.cachedFilesSizes.status, quotaState.cachedFilesSizes.value?.totalSize)")
    .row.row-grid(data-testid="storage-quota-cached-files")
      .row-title-row.row-row
        .row-title {{ t('StorageQuota.CachedFiles') }}
      .row-subtitle {{ getSizeText(quotaState.cachedFilesSizes.status, getFilesSize()) }}
      .row-right
        Button.storage-quota-clear-btn(
          variant="ghost"
          size="sm"
          :disabled="pending.cachedFiles"
          test-id="storage-quota-clear-files"
          @click="clearCachedFiles()"
        ) {{ t('StorageQuota.Clear') }}
    Row(
      v-for="(label, category) in categories"
      :key="category"
      :title="t('StorageQuota.' + label)"
      :subtitle="getSizeText(quotaState.cachedFilesSizes.status, getFilesCategorySize(category))"
      :test-id="'storage-quota-' + category"
    )
      template(#trailing)
        Button(
          size="sm" variant="ghost"
          :disabled="pending.cachedFiles || !getFilesCategorySize(category)"
          :test-id="'storage-clear-' + category"
          @click="clearCachedFiles(category)"
        ) {{ t('StorageQuota.Clear') }}
    Row(v-if="quotaState.path" :title="t('StorageQuota.Folder')" :subtitle="quotaState.path")
    .row-subtitle(v-if="quotaState.path") {{ t('StorageQuota.Managed') }}
    Stack(v-if="quotaState.partitions" gap="sm")
      Button(size="sm" variant="ghost" :disabled="moving" test-id="storage-change-folder" @click="changeFolder") {{ t('StorageQuota.Change') }}
      span(v-if="moveStatus" role="status") {{ moveStatus }}
      Button(size="sm" variant="ghost" @click="controller.openFolder()") {{ t('StorageQuota.Open') }}
    Row(
      v-for="partition in quotaState.partitions"
      :key="partition.mode"
      :title="partition.title + ' · HTTP'"
      :subtitle="formatCacheSize(partition.size)"
    )
      template(#trailing)
        Button(size="sm" variant="ghost" @click="controller.clearPartition(partition)") {{ t('StorageQuota.Clear') }}
    .storage-quota-space
    .row.row-grid(data-testid="storage-quota-stream-chunks")
      .row-title-row.row-row
        .row-title {{ t('StorageQuota.CachedStreamChunks') }}
      .row-subtitle {{ getSizeText(quotaState.cachedVideoStreamChunksSize.status, quotaState.cachedVideoStreamChunksSize.value) }}
      .row-right
        Button.storage-quota-clear-btn(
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
          @change="saveCacheSettings"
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
          @change="saveCacheSettings"
        )
    .storage-quota-space
    Button(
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
