<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {createComponent} from 'solid-js';
import {render} from 'solid-js/web';
import type {FormatterArguments, LangPackKey} from '@lib/langPack';
import type {StorageQuotaControls} from '@components/sidebarLeft/tabs/dataAndStorage/storageQuota';
import {StorageQuota} from '@components/sidebarLeft/tabs/dataAndStorage/storageQuota';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import confirmationPopup from '@components/confirmationPopup';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import {
  createAdapterLifecycle,
  createAppSettingsAdapter,
  createI18nAdapter
} from '@/vue/adapters';
import {
  formatAutoDownloadSize,
  getAutoDownloadSummary,
  hasAutoDownloadChanges,
  isAutomaticMediaDownloadEnabled,
  setAutomaticMediaDownloadEnabled,
  type AutoDownloadKind
} from '@components/vueTabs/dataStorageModel';
import {SETTINGS_INIT} from '@config/state';

const props = defineProps<{
  tab: VueTabBridge,
  openAutoDownload: (kind: AutoDownloadKind) => void
}>();

const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const storageQuotaHost = ref<HTMLDivElement>();
let storageQuotaUnmount: (() => void) | undefined;
let storageQuotaControls: StorageQuotaControls | undefined;

settingsAdapter.subscribe(({settings: nextSettings}) => {
  settings.value = nextSettings;
}, lifecycle);

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

onMounted(() => {
  const host = storageQuotaHost.value;
  if(!host) return;

  storageQuotaUnmount = render(() => SolidJSHotReloadGuardProvider({
    get children() {
      return createComponent(StorageQuota, {
        controlsRef: (controls) => {
          storageQuotaControls = controls;
        }
      });
    }
  }), host);
});

onBeforeUnmount(() => {
  void storageQuotaControls?.save();
  storageQuotaUnmount?.();
  lifecycle.dispose();
});

const isRTL = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().isRTL;
});

const automaticMediaDownloadEnabled = computed(() => isAutomaticMediaDownloadEnabled(settings.value));
const autoDownloadResetDisabled = computed(() => !hasAutoDownloadChanges(settings.value));

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function getChecked(event: Event) {
  return (event.currentTarget as HTMLInputElement).checked;
}

function getSubtitle(kind: AutoDownloadKind) {
  const summary = getAutoDownloadSummary(
    settings.value.autoDownload[kind],
    kind === 'file' ? settings.value.autoDownloadNew.file_size_max : undefined
  );
  const args: FormatterArguments = [];

  if(summary.sizeMax !== undefined) {
    args.push(formatAutoDownloadSize(summary.sizeMax));
  }

  if(summary.peerKeys.length) {
    args.push(summary.peerKeys.map((key) => t(key)).join(', '));
  }

  return i18nAdapter.t(summary.key, args);
}

function setAutomaticMediaDownload(event: Event) {
  const next = setAutomaticMediaDownloadEnabled(
    settings.value.autoDownloadNew,
    getChecked(event)
  );
  void settingsAdapter.setPath(['autoDownloadNew'], next);
  settings.value = settingsAdapter.getSnapshot();
}

function openAutoDownloadTab(kind: AutoDownloadKind) {
  if(!automaticMediaDownloadEnabled.value) return;
  props.openAutoDownload(kind);
}

async function resetAutomaticMediaDownload() {
  try {
    await confirmationPopup({
      titleLangKey: 'ResetAutomaticMediaDownloadAlertTitle',
      descriptionLangKey: 'ResetAutomaticMediaDownloadAlert',
      button: {langKey: 'Reset'}
    });
  } catch{
    return;
  }

  await Promise.all([
    settingsAdapter.setPath(['autoDownload'], structuredClone(SETTINGS_INIT.autoDownload)),
    settingsAdapter.setPath(['autoDownloadNew'], structuredClone(SETTINGS_INIT.autoDownloadNew))
  ]);
  settings.value = settingsAdapter.getSnapshot();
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
          button.row.row-clickable.hover-effect(type="button" data-testid="data-storage-photos" :class="{'is-disabled': !automaticMediaDownloadEnabled}" :aria-disabled="!automaticMediaDownloadEnabled" @click="openAutoDownloadTab('photo')")
            .row-title-row.row-row
              .row-title {{ t('AutoDownloadPhotos') }}
              .row-title.row-title-right.row-title-right-secondary {{ getSubtitle('photo') }}
          button.row.row-clickable.hover-effect(type="button" data-testid="data-storage-videos" :class="{'is-disabled': !automaticMediaDownloadEnabled}" :aria-disabled="!automaticMediaDownloadEnabled" @click="openAutoDownloadTab('video')")
            .row-title-row.row-row
              .row-title {{ t('AutoDownloadVideos') }}
              .row-title.row-title-right.row-title-right-secondary {{ getSubtitle('video') }}
          button.row.row-clickable.hover-effect(type="button" data-testid="data-storage-files" :class="{'is-disabled': !automaticMediaDownloadEnabled}" :aria-disabled="!automaticMediaDownloadEnabled" @click="openAutoDownloadTab('file')")
            .row-title-row.row-row
              .row-title {{ t('AutoDownloadFiles') }}
              .row-title.row-title-right.row-title-right-secondary {{ getSubtitle('file') }}
          button.btn-primary.btn-transparent.primary(type="button" data-testid="data-storage-reset" :disabled="autoDownloadResetDisabled" @click="resetAutomaticMediaDownload")
            span.tgico.button-icon.delete(aria-hidden="true")
            | {{ t('ResetAutomaticMediaDownload') }}
        .sidebar-left-section-caption {{ t('AutoDownloadAudioInfo') }}

  div(data-testid="data-storage-storage-quota" data-legacy-owner="solid-storage-quota" ref="storageQuotaHost")
</template>
