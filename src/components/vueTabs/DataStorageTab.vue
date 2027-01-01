<script setup>
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';
import DownloadPresets from '@components/vueTabs/DownloadPresets.vue';
import AutoSaveSettings from '@components/vueTabs/AutoSaveSettings.vue';
import {canAutoSave} from '@/ui/messages/autoSave';
import BrowserSettings from '@components/vueTabs/BrowserSettings.vue';
import StorageQuota from '@components/vueTabs/StorageQuota.vue';
import {toastNew} from '@components/toast';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter} from '@/vue/adapters';
import {formatAutoDownloadSize, getAutoDownloadSummary, hasAutoDownloadChanges, isAutomaticMediaDownloadEnabled, setAutomaticMediaDownloadEnabled} from '@components/vueTabs/dataStorageModel';
import localHistorySyncer from '@/ugram/storage/localHistorySyncer';
import backend from '@backend';
const RETENTION_OPTIONS = [
    {value: 7, langKey: 'Ugram.History.Retention.7', testId: 'ugram-history-retention-7'},
    {value: 30, langKey: 'Ugram.History.Retention.30', testId: 'ugram-history-retention-30'},
    {value: 90, langKey: 'Ugram.History.Retention.90', testId: 'ugram-history-retention-90'},
    {value: 0, langKey: 'Ugram.History.Retention.Unlimited', testId: 'ugram-history-retention-unlimited'}
];
const props = defineProps({
    tab: {type: Object, required: true},
    openAutoDownload: {type: Function, required: true},
    settingsAdapter: {type: Object, default: undefined},
    i18nAdapter: {type: Object, default: undefined},
    ugramManager: {type: Object, default: undefined},
    offlineSyncController: {type: Object, default: undefined},
    storageQuotaController: {type: Object, default: undefined},
    confirmReset: {type: Function, default: undefined},
    confirmClear: {type: Function, default: undefined},
    openExportData: {type: Function, default: undefined},
    openProxySettings: {type: Function, default: undefined}
});
const settingsAdapter = props.settingsAdapter || createAppSettingsAdapter();
const i18nAdapter = props.i18nAdapter || createI18nAdapter();
const syncController = props.offlineSyncController || localHistorySyncer;

const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const syncStatus = shallowRef(syncController.getStatus());
const languageVersion = ref(0);
const unsubscribeSync = syncController.subscribe((nextStatus) => {
  syncStatus.value = nextStatus;
});
settingsAdapter.subscribe(({settings: nextSettings}) => {
  settings.value = nextSettings;
}, lifecycle);
i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);
onBeforeUnmount(() => {
  unsubscribeSync?.();
  lifecycle.dispose();
});
const isRTL = computed(() => {
    languageVersion.value;
    return i18nAdapter.getSnapshot().isRTL;
});
const automaticMediaDownloadEnabled = computed(() => isAutomaticMediaDownloadEnabled(settings.value));
const autoDownloadResetDisabled = computed(() => !hasAutoDownloadChanges(settings.value));
const ugram = computed(() => settings.value?.ugram || backend.model.localSettings.defaults().ugram);
const offlineSyncEnabled = computed(() => {
  const configured = ugram.value?.history?.offlineSyncEnabled;
  if(typeof configured === 'boolean') {
    return configured;
  }
  return syncStatus.value.enabled !== false;
});
const offlineSyncSummary = computed(() => {
  languageVersion.value;
  if(!offlineSyncEnabled.value) {
    return t('Ugram.Offline.SyncDisabled');
  }
  if(syncStatus.value.running) {
    return t('Ugram.Offline.SyncProgress', [syncStatus.value.syncedChats, syncStatus.value.totalChats]);
  }
  if(syncStatus.value.syncedChats > 0) {
    return t('Ugram.Offline.SyncedCount', [syncStatus.value.syncedChats]);
  }
  return t('Ugram.Offline.SyncReady');
});
function setHistory(key, value) {
  void settingsAdapter.setPath(['ugram', 'history', key], value);
  settings.value = settingsAdapter.getSnapshot();
}
function setOfflineSync(checked) {
  setHistory('offlineSyncEnabled', checked);
  syncController.setEnabled(checked);
}
function triggerSyncNow() {
  if(!offlineSyncEnabled.value || syncStatus.value.running) {
    return;
  }
  if(syncController.syncNow()) {
    toastNew({langPackKey: 'Ugram.Offline.SyncStarted'});
  }
}
function clearHistory() {
  const clearPromise = props.ugramManager ?
    props.ugramManager.clearRecords() :
    backend.localHistory.clearAll();
  void clearPromise.then(() => {
    toastNew({langPackKey: 'Ugram.History.Cleared'});
  });
}
function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}
function getChecked(event) {
    return event.currentTarget.checked;
}
function getSubtitle(kind) {
    const summary = getAutoDownloadSummary(settings.value.autoDownload[kind], kind === 'file' ? backend.model.privacy.autoDownloadLimits(settings.value.autoDownloadNew)?.fileSize : undefined);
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
        settingsAdapter.setPath(['autoDownload'], structuredClone(backend.model.localSettings.defaults().autoDownload)),
        settingsAdapter.setPath(['autoDownloadNew'], structuredClone(backend.model.localSettings.defaults().autoDownloadNew))
    ]);
    settings.value = settingsAdapter.getSnapshot();
}
async function openImport() {
    const {showImportHistory} = await import('@components/popups/importHistory');
    showImportHistory();
}
async function openExportTelegramData() {
    if(props.openExportData) {
        props.openExportData();
        return;
    }
    const {showExportDataPopup} = await import('@components/popups/exportData');
    showExportDataPopup({scope: 'account'});
}
function openProxySettingsTab() {
    if(props.openProxySettings) {
        props.openProxySettings();
        return;
    }
    props.tab?.openProxySettings?.();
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
          DownloadPresets(v-if="backend.supports('files.autoDownload')" :settings="settings.autoDownloadNew" :t="t" @apply="settingsAdapter.setPath(['autoDownloadNew'], $event)")
          button.btn-primary.btn-transparent.primary(type="button" data-testid="data-storage-reset" :disabled="autoDownloadResetDisabled" @click="resetAutomaticMediaDownload")
            Icon.button-icon(name="delete" size="lg")
            | {{ t('ResetAutomaticMediaDownload') }}
        .sidebar-left-section-caption {{ t('AutoDownloadAudioInfo') }}

  AutoSaveSettings(v-if="canAutoSave()" :t="t" :enabled="settings.autoSaveToDownloads?.[backend.session.peekMyId()]" @enable="settingsAdapter.setPath(['autoSaveToDownloads', String(backend.session.peekMyId())], $event)")
  BrowserSettings(v-if="backend.supports('account.browser')" :t="t")

  StorageQuota(
    :confirm="confirmClear"
    :controller="storageQuotaController"
    :i18n-adapter="i18nAdapter"
    :settings-adapter="settingsAdapter"
  )

  .sidebar-left-section-container(data-testid="ugram-settings-history")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.History.Section') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.Offline.SyncRecentChats') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="ugram-offline-sync-toggle"
                    :checked="offlineSyncEnabled"
                    :aria-label="t('Ugram.Offline.SyncRecentChats')"
                    @change="setOfflineSync(getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
          .ugram-offline-sync-action
            span.ugram-offline-sync-summary(data-testid="ugram-offline-sync-summary") {{ offlineSyncSummary }}
            button.ugram-offline-sync-button(
              type="button"
              data-testid="ugram-offline-sync-now"
              :disabled="!offlineSyncEnabled || syncStatus.running"
              @click="triggerSyncNow"
            ) {{ syncStatus.running ? t('Ugram.Offline.SyncingNow') : t('Ugram.Offline.SyncNow') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.History.KeepDeleted') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="ugram-history-keep-deleted"
                    :checked="ugram.history.keepDeletedMessages"
                    :aria-label="t('Ugram.History.KeepDeleted')"
                    @change="setHistory('keepDeletedMessages', getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.History.KeepEdits') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="ugram-history-keep-edits"
                    :checked="ugram.history.keepEditHistory"
                    :aria-label="t('Ugram.History.KeepEdits')"
                    @change="setHistory('keepEditHistory', getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
          .row.no-subtitle
            .row-title-row.row-row
              .row-title {{ t('Ugram.History.Retention') }}
          form
            label.row.no-subtitle.row-clickable.hover-effect(
              v-for="option in RETENTION_OPTIONS"
              :key="option.value"
              :data-testid="option.testId"
              @click="setHistory('retentionDays', option.value)"
            )
              label.radio-field
                input(
                  type="radio"
                  name="ugram-retention"
                  :value="option.value"
                  :checked="ugram.history.retentionDays === option.value"
                  :aria-label="t(option.langKey)"
                  @change="setHistory('retentionDays', option.value)"
                )
                .radio-field-main {{ t(option.langKey) }}
          .row.no-subtitle.row-clickable.hover-effect(
            data-testid="ugram-history-clear"
            role="button"
            tabindex="0"
            @click="clearHistory"
            @keydown.enter.prevent="clearHistory"
            @keydown.space.prevent="clearHistory"
          )
            .row-title-row.row-row
              .row-title {{ t('Ugram.History.Clear') }}

  .sidebar-left-section-container(data-testid="data-storage-proxy-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('DataStorage.ConnectionType') }}
          button.row.no-subtitle.row-clickable.hover-effect(type="button" data-testid="data-storage-proxy-settings" @click="openProxySettingsTab")
            .row-title-row.row-row
              .row-title {{ t('DataStorage.ProxySettings') }}

  .sidebar-left-section-container(data-testid="data-storage-export-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('DataStorage.ExportData') }}
          button.row.no-subtitle.row-clickable.hover-effect(type="button" data-testid="data-storage-export-data" @click="openExportTelegramData")
            .row-title-row.row-row
              .row-title {{ t('DataStorage.ExportTelegramData') }}
          button.row.no-subtitle.row-clickable.hover-effect(
            v-if="backend.supports('history.import')"
            type="button"
            data-testid="import-history"
            @click="openImport"
          )
            .row-title-row.row-row
              .row-title {{ t('ImportHistory') }}
</template>
