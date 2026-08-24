<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import { DURATION_LANG_KEYS } from '@components/wrappers/wrapDuration';
import { getIconContent } from '@components/icon';
import confirmationPopup from '@components/confirmationPopup';
import apiManagerProxy from '@lib/apiManagerProxy';
import styles from '@components/sidebarLeft/tabs/dataAndStorage/storageQuota.module.scss';
import { cacheTimeOptions, formatCacheSize, getCacheSizeOptions, getInitialCacheSizeIdx, getInitialCacheTimeIdx } from '@components/vueTabs/storageQuotaModel';
import { createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter } from '@/vue/adapters';
import { createStorageQuotaController } from '@/vue/settings/storageQuotaController';
const props = defineProps({
    controlsRef: { type: Function, required: false }
});
const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const cacheSizeOptions = getCacheSizeOptions();
const cacheTimeIdx = ref(0);
const cacheSizeIdx = ref(0);
const quotaState = shallowRef({
    cachedFilesSizes: { status: 'loading' },
    cachedVideoStreamChunksSize: { status: 'loading' }
});
const pending = reactive({ cachedFiles: false, streamChunks: false, all: false });
const storageQuotaButtonClass = styles.Button;
settingsAdapter.subscribe(({ settings: nextSettings }) => {
    settings.value = nextSettings;
}, lifecycle);
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
const controller = createStorageQuotaController({
    confirm: (args) => __awaiter(void 0, void 0, void 0, function* () {
        try {
            yield confirmationPopup(Object.assign(Object.assign({}, args), { button: { langKey: 'StorageQuota.Clear' } }));
            return true;
        }
        catch (_a) {
            return false;
        }
    }),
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
    var _a;
    const value = (_a = cacheSizeOptions[index]) !== null && _a !== void 0 ? _a : cacheSizeOptions[cacheSizeOptions.length - 1];
    return value ? formatCacheSize(value) : t('StorageQuota.CacheSizeLimitAuto');
}
function getSizeText(status, value) {
    if (status === 'loading')
        return t('Loading');
    if (status === 'error')
        return t('StorageQuota.FailedToCalculate');
    return formatCacheSize(value || 0);
}
function getFilesCategorySize(category) {
    var _a;
    return (_a = quotaState.value.cachedFilesSizes.value) === null || _a === void 0 ? void 0 : _a.collectedSizeByTypes[category];
}
function setCacheTimeIndex(event) {
    cacheTimeIdx.value = event.currentTarget.valueAsNumber;
}
function setCacheSizeIndex(event) {
    cacheSizeIdx.value = event.currentTarget.valueAsNumber;
}
function saveCacheSettings() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const cacheTTL = (_a = cacheTimeOptions[cacheTimeIdx.value]) === null || _a === void 0 ? void 0 : _a.value;
        const cacheSize = cacheSizeOptions[cacheSizeIdx.value];
        yield Promise.all([
            cacheTTL !== undefined && cacheTTL !== settings.value.cacheTTL ? settingsAdapter.set('cacheTTL', cacheTTL) : Promise.resolve(),
            cacheSize !== undefined && cacheSize !== settings.value.cacheSize ? settingsAdapter.set('cacheSize', cacheSize) : Promise.resolve()
        ]);
    });
}
function clearCachedFiles() {
    return __awaiter(this, void 0, void 0, function* () {
        if (pending.cachedFiles)
            return;
        pending.cachedFiles = true;
        try {
            yield controller.clearCachedFiles();
        }
        finally {
            pending.cachedFiles = false;
        }
    });
}
function clearCachedStreamChunks() {
    return __awaiter(this, void 0, void 0, function* () {
        if (pending.streamChunks)
            return;
        pending.streamChunks = true;
        try {
            yield controller.clearCachedVideoStreamChunks();
        }
        finally {
            pending.streamChunks = false;
        }
    });
}
function clearAllCachedData() {
    return __awaiter(this, void 0, void 0, function* () {
        if (pending.all)
            return;
        pending.all = true;
        try {
            yield controller.clearAllCachedData();
        }
        finally {
            pending.all = false;
        }
    });
}
onMounted(() => {
    var _a;
    cacheTimeIdx.value = getInitialCacheTimeIdx(settings.value.cacheTTL);
    cacheSizeIdx.value = getInitialCacheSizeIdx(settings.value.cacheSize, cacheSizeOptions);
    (_a = props.controlsRef) === null || _a === void 0 ? void 0 : _a.call(props, { save: saveCacheSettings });
    void controller.load();
});
onBeforeUnmount(() => {
    void saveCacheSettings();
    unsubscribeQuota();
    controller.dispose();
    lifecycle.dispose();
});</script>

<template lang="pug">
div.storage-quota-settings(data-testid="data-storage-storage-quota" :dir="isRTL ? 'rtl' : 'ltr'")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('StorageQuota.Title') }}
          .row.row-grid(data-testid="storage-quota-cached-files")
            .row-title-row.row-row
              .row-title {{ t('StorageQuota.CachedFiles') }}
            .row-subtitle {{ getSizeText(quotaState.cachedFilesSizes.status, quotaState.cachedFilesSizes.value?.totalSize) }}
            .row-right
              button(:class="storageQuotaButtonClass + ' primary btn'" type="button" data-testid="storage-quota-clear-files" :disabled="pending.cachedFiles" @click="clearCachedFiles") {{ t('StorageQuota.Clear') }}
          .row.row-with-icon.row-with-padding.no-subtitle(data-testid="storage-quota-images")
            .row-title-row.row-row
              .row-title {{ t('StorageQuota.Images') }}
            .row-subtitle {{ getSizeText(quotaState.cachedFilesSizes.status, getFilesCategorySize('images')) }}
            span.row-icon.tgico.image(aria-hidden="true") {{ getIconContent('image') }}
          .row.row-with-icon.row-with-padding.no-subtitle(data-testid="storage-quota-videos")
            .row-title-row.row-row
              .row-title {{ t('StorageQuota.VideoFiles') }}
            .row-subtitle {{ getSizeText(quotaState.cachedFilesSizes.status, getFilesCategorySize('videos')) }}
            span.row-icon.tgico.play(aria-hidden="true") {{ getIconContent('play') }}
          .row.row-with-icon.row-with-padding.no-subtitle(data-testid="storage-quota-stickers")
            .row-title-row.row-row
              .row-title {{ t('StorageQuota.StickersEmoji') }}
            .row-subtitle {{ getSizeText(quotaState.cachedFilesSizes.status, getFilesCategorySize('stickers')) }}
            span.row-icon.tgico.stickers_face(aria-hidden="true") {{ getIconContent('stickers_face') }}
          .row.row-with-icon.row-with-padding.no-subtitle(data-testid="storage-quota-other")
            .row-title-row.row-row
              .row-title {{ t('StorageQuota.Other') }}
            .row-subtitle {{ getSizeText(quotaState.cachedFilesSizes.status, getFilesCategorySize('other')) }}
            span.row-icon.tgico.limit_file(aria-hidden="true") {{ getIconContent('limit_file') }}
          .storage-quota-space(style="padding-top: 1rem")
          .row.row-grid(data-testid="storage-quota-stream-chunks")
            .row-title-row.row-row
              .row-title {{ t('StorageQuota.CachedStreamChunks') }}
            .row-subtitle {{ getSizeText(quotaState.cachedVideoStreamChunksSize.status, quotaState.cachedVideoStreamChunksSize.value) }}
            .row-right
              button(:class="storageQuotaButtonClass + ' primary btn'" type="button" data-testid="storage-quota-clear-stream-chunks" :disabled="pending.streamChunks" @click="clearCachedStreamChunks") {{ t('StorageQuota.Clear') }}
          .storage-quota-space(style="padding-top: 1rem")
          .range-setting-selector(data-testid="storage-quota-ttl")
            .range-setting-selector-details
              .range-setting-selector-name {{ t('StorageQuota.ClearCacheOlderThan') }}
              .range-setting-selector-value {{ getCacheTimeLabel(cacheTimeIdx) }}
            .progress-line
              .progress-line__filled(:style="{width: cacheTimeProgress + '%'}")
              input.progress-line__seek(type="range" min="0" :max="cacheTimeOptions.length - 1" step="1" :value="cacheTimeIdx" data-testid="storage-quota-ttl-input" :aria-label="t('StorageQuota.ClearCacheOlderThan')" @input="setCacheTimeIndex")
          .storage-quota-space(style="padding-top: 0.5rem")
          .range-setting-selector(data-testid="storage-quota-size")
            .range-setting-selector-details
              .range-setting-selector-name {{ t('StorageQuota.CacheSizeLimit') }}
              .range-setting-selector-value {{ getCacheSizeLabel(cacheSizeIdx) }}
            .progress-line
              .progress-line__filled(:style="{width: cacheSizeProgress + '%'}")
              input.progress-line__seek(type="range" min="0" :max="cacheSizeOptions.length - 1" step="1" :value="cacheSizeIdx" data-testid="storage-quota-size-input" :aria-label="t('StorageQuota.CacheSizeLimit')" @input="setCacheSizeIndex")
          .storage-quota-space(style="padding-top: 1rem")
          button.btn-primary.primary.btn-transparent(type="button" data-testid="storage-quota-clear-all" :disabled="pending.all" @click="clearAllCachedData")
            span.tgico.button-icon.delete(aria-hidden="true") {{ getIconContent('delete') }}
            | {{ t('StorageQuota.ClearAll') }}
    .sidebar-left-section-caption {{ t('StorageQuota.Caption') }}
</template>
