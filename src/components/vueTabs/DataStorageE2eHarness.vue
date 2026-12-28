<script setup vapor>
import {ref} from 'vue';
import AutoDownloadSettingsTab from '@components/vueTabs/AutoDownloadSettingsTab.vue';
import DataStorageTab from '@components/vueTabs/DataStorageTab.vue';

const props = defineProps({
  settingsAdapter: {type: Object, required: true},
  i18nAdapter: {type: Object, required: true},
  storageQuotaController: {type: Object, required: true}
});
const activeKind = ref();
const openAutoDownload = kind => activeKind.value = kind;
const closeAutoDownload = () => activeKind.value = undefined;
</script>

<template lang="pug">
main.data-storage-e2e-shell(data-testid="data-storage-e2e-shell")
  section(:hidden="Boolean(activeKind)")
    DataStorageTab(
      :confirm-clear="async() => true"
      :confirm-reset="async() => true"
      :i18n-adapter="i18nAdapter"
      :open-auto-download="openAutoDownload"
      :settings-adapter="settingsAdapter"
      :storage-quota-controller="storageQuotaController"
      :tab="{}"
    )
  section(v-if="activeKind" data-testid="auto-download-child-route")
    button.btn-primary.btn-transparent.primary(
      type="button"
      data-testid="auto-download-back"
      @click="closeAutoDownload"
    ) Back
    AutoDownloadSettingsTab(
      :i18n-adapter="i18nAdapter"
      :kind="activeKind"
      :settings-adapter="settingsAdapter"
    )
</template>

<style scoped>
.data-storage-e2e-shell {
  box-sizing: border-box;
  inline-size: min(100%, var(--ds-size-696));
  margin-inline: auto;
  min-inline-size: 0;
  padding: var(--ds-space-2);
}
</style>
