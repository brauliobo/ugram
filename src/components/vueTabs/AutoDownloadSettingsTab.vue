<script setup lang="ts">
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import debounce from '@helpers/schedulers/debounce';
import {
  createAdapterLifecycle,
  createAppSettingsAdapter,
  createI18nAdapter
} from '@/vue/adapters';
import {
  formatAutoDownloadSize,
  type AutoDownloadKind
} from '@components/vueTabs/dataStorageModel';
import {
  AUTO_DOWNLOAD_KIND_TITLES,
  AUTO_DOWNLOAD_PEER_OPTIONS,
  getAutoDownloadFileSize,
  getAutoDownloadFileSizeProgress,
  setAutoDownloadPeerType
} from '@components/vueTabs/autoDownloadModel';

const props = defineProps<{kind: AutoDownloadKind}>();
const kind = props.kind;
const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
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
const fileSizeMax = computed(() => settings.value.autoDownloadNew.file_size_max);
const fileSizeProgress = computed(() => getAutoDownloadFileSizeProgress(fileSizeMax.value));

function t(key: LangPackKey, args?: Parameters<typeof i18nAdapter.t>[1]) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function getChecked(event: Event) {
  return (event.currentTarget as HTMLInputElement).checked;
}

function setPeerType(key: keyof typeof peerSettings.value, enabled: boolean) {
  const next = setAutoDownloadPeerType(peerSettings.value, key, enabled);
  void settingsAdapter.setPath(['autoDownload', kind], next);
  settings.value = settingsAdapter.getSnapshot();
}

const debouncedSaveFileSize = debounce((sizeMax: number) => {
  return settingsAdapter.setPath(['autoDownloadNew', 'file_size_max'], sizeMax);
}, 200, false, true);

function setFileSizeProgress(event: Event) {
  const progress = (event.currentTarget as HTMLInputElement).valueAsNumber;
  const sizeMax = getAutoDownloadFileSize(progress);
  settings.value = {
    ...settings.value,
    autoDownloadNew: {
      ...settings.value.autoDownloadNew,
      file_size_max: sizeMax
    }
  };
  void debouncedSaveFileSize(sizeMax);
}

onBeforeUnmount(() => {
  debouncedSaveFileSize.clearTimeout();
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
