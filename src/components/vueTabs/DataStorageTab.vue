<script setup vapor>
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import StorageQuota from '@components/vueTabs/StorageQuota.vue';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter} from '@/vue/adapters';
import {formatAutoDownloadSize, getAutoDownloadSummary, hasAutoDownloadChanges, isAutomaticMediaDownloadEnabled, setAutomaticMediaDownloadEnabled} from '@components/vueTabs/dataStorageModel';
import {SETTINGS_INIT} from '@config/state';
const props = defineProps({
    tab: {type: Object, required: true},
    openAutoDownload: {type: Function, required: true},
    settingsAdapter: {type: Object, default: undefined},
    i18nAdapter: {type: Object, default: undefined},
    storageQuotaController: {type: Object, default: undefined},
    confirmReset: {type: Function, default: undefined},
    confirmClear: {type: Function, default: undefined},
    openExportData: {type: Function, default: undefined}
});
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
onBeforeUnmount(() => {
    lifecycle.dispose();
});
const isRTL = computed(() => {
    languageVersion.value;
    return i18nAdapter.getSnapshot().isRTL;
});
const automaticMediaDownloadEnabled = computed(() => isAutomaticMediaDownloadEnabled(settings.value));
const autoDownloadResetDisabled = computed(() => !hasAutoDownloadChanges(settings.value));
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function getChecked(event) {
    return event.currentTarget.checked;
}
function getSubtitle(kind) {
    const summary = getAutoDownloadSummary(settings.value.autoDownload[kind], kind === 'file' ? settings.value.autoDownloadNew.file_size_max : undefined);
    const args = [];
    if(summary.sizeMax !== undefined) {
        args.push(formatAutoDownloadSize(summary.sizeMax));
    }
    if(summary.peerKeys.length) {
        args.push(summary.peerKeys.map((key) => t(key)).join(', '));
    }
    return i18nAdapter.t(summary.key, args);
}
function setAutomaticMediaDownload(event) {
    const next = setAutomaticMediaDownloadEnabled(settings.value.autoDownloadNew, getChecked(event));
    void settingsAdapter.setPath(['autoDownloadNew'], next);
    settings.value = settingsAdapter.getSnapshot();
}
function openAutoDownloadTab(kind) {
    if(!automaticMediaDownloadEnabled.value)
        return;
    props.openAutoDownload(kind);
}
async function resetAutomaticMediaDownload() {
    if(props.confirmReset) {
        if(!await props.confirmReset())
            return;
    }
    else {
        try {
            const {default: confirmationPopup} = await import('@components/confirmationPopup');
            await confirmationPopup({
                titleLangKey: 'ResetAutomaticMediaDownloadAlertTitle',
                descriptionLangKey: 'ResetAutomaticMediaDownloadAlert',
                button: {langKey: 'Reset'}
            });
        }
        catch{
            return;
        }
    }
    await Promise.all([
        settingsAdapter.setPath(['autoDownload'], structuredClone(SETTINGS_INIT.autoDownload)),
        settingsAdapter.setPath(['autoDownloadNew'], structuredClone(SETTINGS_INIT.autoDownloadNew))
    ]);
    settings.value = settingsAdapter.getSnapshot();
}
async function openExportTelegramData() {
    if(props.openExportData) {
        props.openExportData();
        return;
    }
    const {showExportDataPopup} = await import('@components/popups/exportData');
    showExportDataPopup({scope: 'account'});
}
</script>

<template lang="pug">
div.data-storage-settings(data-testid="data-storage-settings" :dir="isRTL ? 'rtl' : 'ltr'")
  .sidebar-left-section-container(data-testid="data-storage-auto-download")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('AutomaticMediaDownload') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('AutoDownloadMedia') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="data-storage-auto-download-toggle" :checked="automaticMediaDownloadEnabled" :aria-label="t('AutoDownloadMedia')" @change="setAutomaticMediaDownload")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          button.row.no-subtitle.row-clickable.hover-effect(type="button" data-testid="data-storage-photos" :class="{'is-disabled': !automaticMediaDownloadEnabled}" :aria-disabled="!automaticMediaDownloadEnabled" @click="openAutoDownloadTab('photo')")
            .row-title-row.row-row
              .row-title {{ t('AutoDownloadPhotos') }}
              .row-title.row-title-right.row-title-right-secondary {{ getSubtitle('photo') }}
          button.row.no-subtitle.row-clickable.hover-effect(type="button" data-testid="data-storage-videos" :class="{'is-disabled': !automaticMediaDownloadEnabled}" :aria-disabled="!automaticMediaDownloadEnabled" @click="openAutoDownloadTab('video')")
            .row-title-row.row-row
              .row-title {{ t('AutoDownloadVideos') }}
              .row-title.row-title-right.row-title-right-secondary {{ getSubtitle('video') }}
          button.row.no-subtitle.row-clickable.hover-effect(type="button" data-testid="data-storage-files" :class="{'is-disabled': !automaticMediaDownloadEnabled}" :aria-disabled="!automaticMediaDownloadEnabled" @click="openAutoDownloadTab('file')")
            .row-title-row.row-row
              .row-title {{ t('AutoDownloadFiles') }}
              .row-title.row-title-right.row-title-right-secondary {{ getSubtitle('file') }}
          button.btn-primary.btn-transparent.primary(type="button" data-testid="data-storage-reset" :disabled="autoDownloadResetDisabled" @click="resetAutomaticMediaDownload")
            span.tgico.button-icon.delete(aria-hidden="true")
            | {{ t('ResetAutomaticMediaDownload') }}
        .sidebar-left-section-caption {{ t('AutoDownloadAudioInfo') }}

  StorageQuota(
    :confirm="confirmClear"
    :controller="storageQuotaController"
    :i18n-adapter="i18nAdapter"
    :settings-adapter="settingsAdapter"
  )

  .sidebar-left-section-container(data-testid="data-storage-export-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name Export Data
          button.row.no-subtitle.row-clickable.hover-effect(type="button" data-testid="data-storage-export-data" @click="openExportTelegramData")
            .row-title-row.row-row
              .row-title Export Telegram Data
</template>
