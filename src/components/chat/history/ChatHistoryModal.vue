<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Row from '@/vue/common/layout/Row.vue';
import Section from '@/vue/common/layout/Section.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import Switch from '@/vue/common/inputs/Switch.vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  controller: {type: Object, required: true},
  onClose: {type: Function, required: true},
  i18nAdapter: {type: Object, default: undefined}
});

const i18n = props.i18nAdapter || createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const snapshot = ref(props.controller.getSnapshot());
const languageVersion = ref(0);
let unsubscribeController;
let unsubscribeLanguage;

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const isDownloading = computed(() => Boolean(snapshot.value.downloadStatus?.running));
const downloadProgressPercent = computed(() => {
  const {savedCount, totalCount} = snapshot.value.downloadStatus || {};
  if(!totalCount || totalCount <= 0) {
    return null;
  }
  return Math.max(0, Math.min(100, Math.round((savedCount / totalCount) * 100)));
});
const hasAnySavedHistory = computed(() => {
  const stats = snapshot.value.stats;
  return Boolean(stats.savedMessages > 0 || stats.deletedMessages > 0 || stats.editedMessages > 0);
});
const isBusy = computed(() => Boolean(snapshot.value.busyAction));

function onKeepFullChange(checked) {
  void props.controller.toggleKeepFull(checked);
}

function onKeydown(event) {
  if(event.key === 'Escape' && !event.defaultPrevented) {
    event.preventDefault();
    event.stopPropagation();
    props.onClose();
  }
}

onMounted(() => {
  unsubscribeController = props.controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  });
  unsubscribeLanguage = i18n.subscribe(() => {
    languageVersion.value += 1;
  }, lifecycle);
});

onBeforeUnmount(() => {
  unsubscribeLanguage?.();
  unsubscribeController?.();
  props.controller.dispose?.();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.chat-history-modal-backdrop(
  data-testid="chat-history-modal"
  role="dialog"
  aria-modal="true"
  :aria-label="t('ChatHistory.Title')"
  @click.self="onClose()"
  @keydown="onKeydown"
)
  .chat-history-modal-card
    PopupLayout(gap="md")
      template(#header="")
        .chat-history-modal-header
          .chat-history-modal-heading
            h2.chat-history-modal-title(data-testid="chat-history-modal-title") {{ t('ChatHistory.Title') }}
            p.chat-history-modal-subtitle(v-if="snapshot.peerTitle" data-testid="chat-history-modal-subtitle") {{ snapshot.peerTitle }}
          Button(
            variant="ghost"
            size="sm"
            icon="close"
            :aria-label="t('Close')"
            test-id="chat-history-modal-close"
            @click="onClose()"
          )

      StateBlock(
        v-if="snapshot.loading"
        kind="loading"
        icon="recent"
        :title="t('Loading')"
        :compact="true"
        test-id="chat-history-loading"
      )

      StateBlock(
        v-else-if="snapshot.error"
        kind="error"
        icon="info"
        :title="snapshot.error"
        :action-label="t('Retry')"
        action-test-id="chat-history-retry"
        :compact="true"
        test-id="chat-history-error"
        @action="controller.load()"
      )

      Stack(v-else="" direction="column" gap="md" :full-width="true")
        Section.chat-history-banner(
          v-if="isDownloading"
          variant="subtle"
          :padded="true"
          gap="sm"
          data-testid="chat-history-download-banner"
        )
          Stack(direction="row" align="center" justify="between" gap="sm" :full-width="true")
            Stack(direction="row" align="center" gap="sm")
              Icon(name="download" size="md" :accent="true")
              span.chat-history-banner-text(data-testid="chat-history-download-progress-text") {{ t('ChatHistory.DownloadingProgress', [snapshot.downloadStatus.savedCount]) }}
            Button(
              variant="ghost"
              size="sm"
              test-id="chat-history-stop-banner"
              @click="controller.toggleDownload()"
            ) {{ t('ChatHistory.StopDownload') }}
          .chat-history-progress-track(role="progressbar" :aria-valuenow="downloadProgressPercent === null ? undefined : downloadProgressPercent")
            .chat-history-progress-bar(
              :class="{'is-indeterminate': downloadProgressPercent === null}"
              :style="downloadProgressPercent !== null ? {width: `${downloadProgressPercent}%`} : undefined"
            )

        Section(variant="card" :padded="false" gap="none")
          SectionHeader(:title="t('ChatHistory.OverviewSection')" test-id="chat-history-overview-header")
          Row(
            icon="saved"
            :title="t('ChatHistory.SavedMessages')"
            :value="snapshot.stats.savedMessages"
            :bordered="true"
            :compact="true"
            test-id="chat-history-stat-saved"
          )
          Row(
            icon="delete"
            :title="t('ChatHistory.DeletedKept')"
            :value="snapshot.stats.deletedMessages"
            :bordered="true"
            :compact="true"
            test-id="chat-history-stat-deleted"
          )
          Row(
            icon="edit"
            :title="t('ChatHistory.EditedKept')"
            :value="snapshot.stats.editedMessages"
            :bordered="true"
            :compact="true"
            test-id="chat-history-stat-edited"
          )

        Section(variant="card" :padded="false" gap="none")
          SectionHeader(:title="t('ChatHistory.ActionsSection')" test-id="chat-history-actions-header")
          Row(
            icon="saved"
            :title="t('ChatHistory.KeepFull')"
            :subtitle="t('ChatHistory.KeepFullHint')"
            :bordered="true"
            test-id="chat-history-keep-full-row"
          )
            template(#trailing="")
              Switch(
                :checked="snapshot.stats.keepFullHistory"
                :disabled="snapshot.busyAction === 'keepFull'"
                :aria-label="t('ChatHistory.KeepFull')"
                test-id="chat-history-keep-full-switch"
                @change="onKeepFullChange"
              )
          Row(
            :clickable="true"
            :icon="isDownloading ? 'stop' : 'download'"
            :title="isDownloading ? t('ChatHistory.StopDownload') : t('ChatHistory.DownloadFull')"
            :disabled="snapshot.busyAction === 'download'"
            :bordered="true"
            test-id="chat-history-download-row"
            @click="controller.toggleDownload()"
          )
          Row(
            :clickable="true"
            icon="forward"
            :title="t('ChatHistory.Export')"
            :bordered="true"
            test-id="chat-history-export-row"
            @click="controller.exportHistory()"
          )

        Section(variant="card" :padded="false" gap="none")
          SectionHeader(:title="t('ChatHistory.CleanupSection')" variant="muted" test-id="chat-history-cleanup-header")
          Row(
            :clickable="true"
            :danger="true"
            icon="delete"
            :title="t('ChatHistory.RemoveDeleted')"
            :value="snapshot.stats.deletedMessages"
            :disabled="snapshot.stats.deletedMessages <= 0 || isBusy"
            :bordered="true"
            test-id="chat-history-remove-deleted-row"
            @click="controller.removeDeleted()"
          )
          Row(
            :clickable="true"
            icon="edit"
            :title="t('ChatHistory.ClearEdits')"
            :value="snapshot.stats.editedMessages"
            :disabled="snapshot.stats.editedMessages <= 0 || isBusy"
            :bordered="true"
            test-id="chat-history-clear-edits-row"
            @click="controller.clearEdits()"
          )
          Row(
            :clickable="true"
            icon="deleteleft"
            :title="t('ChatHistory.ClearOfflineCopy')"
            :value="snapshot.stats.savedMessages"
            :disabled="snapshot.stats.savedMessages <= 0 || isBusy"
            :bordered="true"
            test-id="chat-history-clear-offline-row"
            @click="controller.clearOfflineCopy()"
          )
          Row(
            :clickable="true"
            :danger="true"
            icon="delete"
            :title="t('ChatHistory.ClearAllSaved')"
            :disabled="!hasAnySavedHistory || isBusy"
            :bordered="true"
            test-id="chat-history-clear-all-row"
            @click="controller.clearAllSaved()"
          )

      template(#footer="")
        Button(
          variant="secondary"
          size="md"
          test-id="chat-history-modal-done"
          @click="onClose()"
        ) {{ t('Close') }}
</template>

<style scoped>
.chat-history-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--ds-z-drawer);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ds-space-4);
  background: var(--ds-black-45);
  box-sizing: border-box;
}

.chat-history-modal-card {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: var(--ds-size-480);
  max-height: min(86vh, var(--ds-size-720));
  padding: var(--ds-space-4);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-xl);
  background: var(--ds-surface-recessed);
  color: var(--primary-text-color);
  box-shadow: var(--ds-shadow-lg);
  overflow: hidden;
  box-sizing: border-box;
}

.chat-history-modal-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--ds-space-3);
}

.chat-history-modal-heading {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
  min-width: 0;
}

.chat-history-modal-title {
  margin: 0;
  color: var(--primary-text-color);
  font-size: var(--ds-text-2xl);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading-snug);
}

.chat-history-modal-subtitle {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-normal);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chat-history-banner-text {
  color: var(--primary-text-color);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
}

.chat-history-progress-track {
  position: relative;
  width: 100%;
  height: var(--ds-space-1-5);
  overflow: hidden;
  border-radius: var(--ds-radius-pill);
  background: var(--ds-border-default);
}

.chat-history-progress-bar {
  height: 100%;
  border-radius: var(--ds-radius-pill);
  background: var(--ds-accent-telegram);
  transition: width var(--ds-duration-normal) var(--ds-ease-standard);
}

.chat-history-progress-bar.is-indeterminate {
  width: var(--ds-pct-50);
  animation: chat-history-progress-slide var(--ds-duration-long) var(--ds-ease-standard) infinite alternate;
}

@keyframes chat-history-progress-slide {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(100%);
  }
}
</style>
