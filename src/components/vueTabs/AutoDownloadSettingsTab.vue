<script setup>
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import debounce from '@helpers/schedulers/debounce';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter} from '@/vue/adapters';
import {formatAutoDownloadSize} from '@components/vueTabs/dataStorageModel';
import {AUTO_DOWNLOAD_KIND_TITLES, AUTO_DOWNLOAD_PEER_OPTIONS, getAutoDownloadFileSize, getAutoDownloadFileSizeProgress, setAutoDownloadPeerType} from '@components/vueTabs/autoDownloadModel';
import backend from '@backend';
const props = defineProps({
    kind: {type: String, required: true},
    settingsAdapter: {type: Object, default: undefined},
    i18nAdapter: {type: Object, default: undefined}
});
const kind = props.kind;
const settingsAdapter = props.settingsAdapter || createAppSettingsAdapter();
const i18nAdapter = props.i18nAdapter || createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
settingsAdapter.subscribe(({settings: nextSettings}) => {
    settings.value = nextSettings;
}, lifecycle);
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
const peerSettings = computed(() => settings.value.autoDownload[kind]);
const fileSizeMax = computed(() => backend.model.privacy.autoDownloadLimits(settings.value.autoDownloadNew)?.fileSize);
const fileSizeProgress = computed(() => getAutoDownloadFileSizeProgress(fileSizeMax.value));
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function getChecked(event) {
    return event.currentTarget.checked;
}
function setPeerType(key, enabled) {
    const next = setAutoDownloadPeerType(peerSettings.value, key, enabled);
    void settingsAdapter.setPath(['autoDownload', kind], next);
    settings.value = settingsAdapter.getSnapshot();
}
let pendingFileSizeMax;
const debouncedSaveFileSize = debounce((sizeMax) => {
    pendingFileSizeMax = undefined;
    return settingsAdapter.setPath(['autoDownloadNew', 'file_size_max'], sizeMax);
}, 200, false, true);
function setFileSizeProgress(event) {
    const progress = event.currentTarget.valueAsNumber;
    const sizeMax = getAutoDownloadFileSize(progress);
    pendingFileSizeMax = sizeMax;
    settings.value = Object.assign(Object.assign({}, settings.value), {autoDownloadNew: Object.assign(Object.assign({}, settings.value.autoDownloadNew), {file_size_max: sizeMax})});
    void debouncedSaveFileSize(sizeMax);
}
onBeforeUnmount(() => {
    if(debouncedSaveFileSize.isDebounced()) {
        debouncedSaveFileSize.clearTimeout();
        if(pendingFileSizeMax !== undefined) {
            void settingsAdapter.setPath(['autoDownloadNew', 'file_size_max'], pendingFileSizeMax);
        }
    }
    pendingFileSizeMax = undefined;
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.auto-download-settings(:data-testid="'auto-download-' + kind + '-settings'")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        hr
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t(AUTO_DOWNLOAD_KIND_TITLES[kind]) }}
          label.row.no-subtitle.row-clickable.hover-effect(v-for="option in AUTO_DOWNLOAD_PEER_OPTIONS" :key="option.key")
            .row-title-row.row-row
              .row-title {{ t(option.label) }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    :data-testid="'auto-download-' + kind + '-' + option.key"
                    :checked="peerSettings[option.key]"
                    :aria-label="t(option.label)"
                    @change="setPeerType(option.key, getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
          .range-setting-selector(v-if="kind === 'file'" data-testid="auto-download-file-size")
            .range-setting-selector-details
              .range-setting-selector-name {{ t('AutoDownloadMaxFileSize') }}
              .range-setting-selector-value(data-testid="auto-download-file-size-value") {{ t('AutodownloadSizeLimitUpTo', [formatAutoDownloadSize(fileSizeMax)]) }}
            .progress-line
              .progress-line__filled(:style="{width: fileSizeProgress * 100 + '%'}")
              input.progress-line__seek(
                type="range"
                min="0"
                max="1"
                step="0.01"
                :value="fileSizeProgress"
                data-testid="auto-download-file-size-input"
                :aria-label="t('AutoDownloadMaxFileSize')"
                @input="setFileSizeProgress"
              )
</template>
