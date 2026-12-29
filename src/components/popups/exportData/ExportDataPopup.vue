<script setup vapor>
import {computed, onBeforeUnmount, reactive} from 'vue';
import rootScope from '@lib/rootScope';
import {
  createExportDataController,
  createExportDataState,
  MEDIA_MAX_SIZE_PRESETS_MB
} from '@components/popups/exportData/exportDataController';

const props = defineProps({
  scope: {type: String, default: undefined},
  peerId: {type: [Number, String], default: undefined},
  peerTitle: {type: String, default: ''},
  threadId: {type: [Number, String], default: undefined},
  topicTitle: {type: String, default: ''},
  managers: {type: Object, default: undefined},
  onClose: {type: Function, default: undefined}
});

const state = reactive(createExportDataState({
  scope: props.scope,
  peerId: props.peerId,
  peerTitle: props.peerTitle,
  threadId: props.threadId,
  topicTitle: props.topicTitle
}));

const controller = createExportDataController({
  state,
  managers: props.managers || rootScope.managers
});

const MEDIA_ITEMS = [
  {key: 'photos', label: 'Photos'},
  {key: 'videos', label: 'Video files'},
  {key: 'voiceMessages', label: 'Voice messages'},
  {key: 'videoMessages', label: 'Round video messages'},
  {key: 'stickers', label: 'Stickers'},
  {key: 'gifs', label: 'GIFs'},
  {key: 'files', label: 'Other files'}
];

const ACCOUNT_ITEMS = [
  {key: 'contacts', label: 'Contacts list'},
  {key: 'personalChats', label: 'Personal chats'},
  {key: 'groups', label: 'Groups'},
  {key: 'channels', label: 'Channels'}
];

const isRunning = computed(() => state.status === 'running');
const hasSinglePeer = computed(() => state.peerId !== undefined && state.peerId !== null);
const hasTopic = computed(() => hasSinglePeer.value && !!state.threadId);
const scopeSummary = computed(() => {
  if(state.scope === 'topic') {
    return state.topicTitle ? `Forum topic: ${state.topicTitle}` : `Forum topic #${state.threadId}`;
  }
  if(state.scope === 'chat') {
    return state.peerTitle ? `Chat: ${state.peerTitle}` : `Chat #${state.peerId}`;
  }
  return 'Full Telegram account data';
});

const progressLabel = computed(() => {
  if(state.status === 'completed') {
    const parts = [`${state.exportedMessagesCount} messages`];
    if(state.exportedContactsCount > 0) parts.push(`${state.exportedContactsCount} contacts`);
    if(state.exportedMediaCount > 0) parts.push(`${state.exportedMediaCount} media files`);
    if(state.skippedMediaCount > 0) parts.push(`${state.skippedMediaCount} skipped`);
    return `Export complete (${parts.join(', ')} saved to ${state.fileName})`;
  }
  if(state.status === 'cancelled') {
    return 'Export cancelled';
  }
  if(state.progress.phase === 'initializing') return 'Starting takeout session...';
  if(state.progress.phase === 'contacts') return 'Exporting contacts...';
  if(state.progress.phase === 'downloading_media') {
    const skipped = state.skippedMediaCount + state.failedMediaCount;
    return `Downloading media... ${state.progress.percent}% (${state.exportedMediaCount} saved${skipped ? `, ${skipped} skipped` : ''})`;
  }
  if(state.progress.phase === 'serializing') {
    return state.includeMediaFiles ? 'Packaging ZIP archive...' : 'Preparing export file...';
  }
  return `Exporting messages... ${state.progress.percent}% (${state.exportedMessagesCount} collected)`;
});

function onFromDateChange(event) {
  controller.setDateRange({fromDate: event.currentTarget.value});
}

function onToDateChange(event) {
  controller.setDateRange({toDate: event.currentTarget.value});
}

function onMediaToggle(key, event) {
  controller.toggleMediaOption(key, event.currentTarget.checked);
}

function onIncludeMediaFilesToggle(event) {
  controller.setIncludeMediaFiles(event.currentTarget.checked);
}

function onAccountSectionToggle(key, event) {
  controller.toggleAccountSection(key, event.currentTarget.checked);
}

function handleStart() {
  void controller.startExport();
}

function handleCancel() {
  void controller.cancelExport();
}

function handleClose() {
  if(isRunning.value) {
    void controller.cancelExport();
  }
  props.onClose?.();
}

onBeforeUnmount(() => {
  controller.dispose();
});
</script>

<template lang="pug">
.export-data-popup(data-testid="export-data-popup")
  .export-data-section
    .export-data-section-title Scope
    .export-data-scope-summary(data-testid="export-data-scope-summary") {{ scopeSummary }}
    .export-data-segmented(v-if="hasSinglePeer")
      button.export-data-chip(
        v-if="hasTopic"
        type="button"
        data-testid="export-scope-topic"
        :class="{'is-active': state.scope === 'topic'}"
        :disabled="isRunning"
        @click="controller.setScope('topic')"
      ) Topic
      button.export-data-chip(
        type="button"
        data-testid="export-scope-chat"
        :class="{'is-active': state.scope === 'chat'}"
        :disabled="isRunning"
        @click="controller.setScope('chat')"
      ) Chat
      button.export-data-chip(
        type="button"
        data-testid="export-scope-account"
        :class="{'is-active': state.scope === 'account'}"
        :disabled="isRunning"
        @click="controller.setScope('account')"
      ) Full Account

  .export-data-section
    .export-data-section-title Format
    .export-data-segmented
      button.export-data-chip(
        type="button"
        data-testid="export-format-json"
        :class="{'is-active': state.format === 'json'}"
        :disabled="isRunning"
        @click="controller.setFormat('json')"
      ) Machine-readable JSON
      button.export-data-chip(
        type="button"
        data-testid="export-format-html"
        :class="{'is-active': state.format === 'html'}"
        :disabled="isRunning"
        @click="controller.setFormat('html')"
      ) Human-readable HTML

  .export-data-section
    .export-data-section-title Date Range
    .export-data-dates
      label.export-data-date-field
        span.export-data-field-label From
        input.export-data-input(
          type="date"
          data-testid="export-date-from"
          :value="state.fromDate"
          :disabled="isRunning"
          @change="onFromDateChange"
        )
      label.export-data-date-field
        span.export-data-field-label To
        input.export-data-input(
          type="date"
          data-testid="export-date-to"
          :value="state.toDate"
          :disabled="isRunning"
          @change="onToDateChange"
        )

  .export-data-section(v-if="state.scope === 'account'")
    .export-data-section-title Account Data
    .export-data-checklist
      label.export-data-check(v-for="item in ACCOUNT_ITEMS" :key="item.key")
        input(
          type="checkbox"
          :data-testid="'export-account-' + item.key"
          :checked="state.accountSections[item.key]"
          :disabled="isRunning"
          @change="onAccountSectionToggle(item.key, $event)"
        )
        span {{ item.label }}

  .export-data-section
    .export-data-section-title {{ state.includeMediaFiles ? 'Include Media Files' : 'Include Media Metadata' }}
    label.export-data-check
      input(
        type="checkbox"
        data-testid="export-media-include-files"
        :checked="state.includeMediaFiles"
        :disabled="isRunning"
        @change="onIncludeMediaFilesToggle"
      )
      span Download binary media files (ZIP archive)
    .export-data-size-limit(v-if="state.includeMediaFiles" data-testid="export-media-size-limit")
      .export-data-field-label Size limit per file
      .export-data-segmented
        button.export-data-chip(
          v-for="limitMb in MEDIA_MAX_SIZE_PRESETS_MB"
          :key="limitMb"
          type="button"
          :data-testid="'export-media-size-' + limitMb"
          :class="{'is-active': state.mediaMaxSizeMb === limitMb}"
          :disabled="isRunning"
          @click="controller.setMediaMaxSizeMb(limitMb)"
        ) {{ limitMb }} MB
    .export-data-checklist
      label.export-data-check(v-for="item in MEDIA_ITEMS" :key="item.key")
        input(
          type="checkbox"
          :data-testid="'export-media-' + item.key"
          :checked="state.media[item.key]"
          :disabled="isRunning"
          @change="onMediaToggle(item.key, $event)"
        )
        span {{ item.label }}

  .export-data-progress(v-if="state.status === 'running' || state.status === 'completed' || state.status === 'cancelled'" data-testid="export-data-progress")
    .export-data-progress-track
      .export-data-progress-bar(:style="{width: state.progress.percent + '%'}")
    .export-data-progress-label {{ progressLabel }}

  .export-data-error(v-if="state.error" role="alert" data-testid="export-data-error") {{ state.error }}

  .export-data-actions
    button.btn-primary.btn-transparent(
      v-if="isRunning"
      type="button"
      data-testid="export-data-cancel"
      @click="handleCancel"
    ) Cancel
    button.btn-primary.btn-transparent(
      v-else
      type="button"
      data-testid="export-data-close"
      @click="handleClose"
    ) Close
    button.btn-primary.btn-color-primary(
      type="button"
      data-testid="export-data-start"
      :disabled="isRunning"
      @click="handleStart"
    ) {{ state.status === 'completed' ? 'Export Again' : 'Export' }}
</template>

<style scoped lang="scss">
.export-data-popup {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-3);
  color: var(--ds-text-primary);
  font-size: var(--ds-text-md);
}

.export-data-section {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
  padding: var(--ds-space-3);
  border: var(--ds-space-px) solid var(--ds-border-default);
  border-radius: var(--ds-radius-lg);
  background: var(--ds-surface-elevated);
}

.export-data-section-title {
  color: var(--ds-text-secondary);
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-semibold);
}

.export-data-scope-summary {
  color: var(--ds-text-primary);
  font-size: var(--ds-text-md);
}

.export-data-segmented {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-space-2);
}

.export-data-chip {
  padding: var(--ds-space-1-5) var(--ds-space-3);
  border: var(--ds-space-px) solid var(--ds-border-default);
  border-radius: var(--ds-radius-pill);
  background: transparent;
  color: var(--ds-text-primary);
  font-size: var(--ds-text-sm);
  cursor: pointer;

  &.is-active {
    border-color: var(--ds-accent-telegram);
    background: var(--ds-accent-telegram);
    color: var(--ds-on-accent);
  }

  &:disabled {
    opacity: var(--ds-opacity-disabled);
    cursor: default;
  }
}

.export-data-dates {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ds-space-2);
}

.export-data-date-field {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1);
}

.export-data-size-limit {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1-5);
}

.export-data-field-label {
  color: var(--ds-text-secondary);
  font-size: var(--ds-text-sm);
}

.export-data-input {
  padding: var(--ds-space-1-5) var(--ds-space-2-5);
  border: var(--ds-space-px) solid var(--ds-border-default);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-elevated);
  color: var(--ds-text-primary);
  font-size: var(--ds-text-base);
}

.export-data-checklist {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ds-space-2);
}

.export-data-check {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  font-size: var(--ds-text-base);
  cursor: pointer;
}

.export-data-progress {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1-5);
}

.export-data-progress-track {
  height: var(--ds-space-1-5);
  overflow: hidden;
  border-radius: var(--ds-radius-pill);
  background: var(--ds-border-default);
}

.export-data-progress-bar {
  height: 100%;
  background: var(--ds-accent-telegram);
  transition: width var(--ds-duration-normal) var(--ds-ease-standard);
}

.export-data-progress-label {
  color: var(--ds-text-secondary);
  font-size: var(--ds-text-sm);
}

.export-data-error {
  padding: var(--ds-space-2) var(--ds-space-3);
  border-radius: var(--ds-radius-md);
  border: var(--ds-space-px) solid var(--ds-danger);
  color: var(--ds-danger);
  font-size: var(--ds-text-sm);
}

.export-data-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--ds-space-2);
}
</style>
