<script setup vapor>
import {computed, onBeforeUnmount, reactive} from 'vue';
import rootScope from '@lib/rootScope';
import {
  createExportDataController,
  createExportDataState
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
    return `Export complete (${state.exportedMessagesCount} messages saved to ${state.fileName})`;
  }
  if(state.status === 'cancelled') {
    return 'Export cancelled';
  }
  if(state.progress.phase === 'initializing') return 'Starting takeout session...';
  if(state.progress.phase === 'serializing') return 'Preparing export file...';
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
    .export-data-section-title Include Media Metadata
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
  gap: var(--spacing-3, 0.75rem);
  color: var(--primary-text-color);
  font-size: var(--type-body-size, 0.9375rem);
}

.export-data-section {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2, 0.5rem);
  padding: var(--spacing-3, 0.75rem);
  border: 1px solid var(--border-color);
  border-radius: 0.75rem;
  background: var(--surface-color);
}

.export-data-section-title {
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size, 0.8125rem);
  font-weight: 600;
}

.export-data-scope-summary {
  color: var(--primary-text-color);
  font-size: var(--type-body-size, 0.9375rem);
}

.export-data-segmented {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-2, 0.5rem);
}

.export-data-chip {
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--border-color);
  border-radius: 999px;
  background: transparent;
  color: var(--primary-text-color);
  font-size: var(--type-secondary-size, 0.8125rem);
  cursor: pointer;

  &.is-active {
    border-color: var(--primary-color);
    background: var(--primary-color);
    color: var(--surface-color);
  }

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
}

.export-data-dates {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--spacing-2, 0.5rem);
}

.export-data-date-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.export-data-field-label {
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size, 0.8125rem);
}

.export-data-input {
  padding: 0.45rem 0.625rem;
  border: 1px solid var(--border-color);
  border-radius: 0.5rem;
  background: var(--surface-color);
  color: var(--primary-text-color);
  font-size: var(--type-secondary-size, 0.875rem);
}

.export-data-checklist {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--spacing-2, 0.5rem);
}

.export-data-check {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: var(--type-secondary-size, 0.875rem);
  cursor: pointer;
}

.export-data-progress {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.export-data-progress-track {
  height: 0.375rem;
  overflow: hidden;
  border-radius: 999px;
  background: var(--border-color);
}

.export-data-progress-bar {
  height: 100%;
  background: var(--primary-color);
  transition: width 0.2s ease;
}

.export-data-progress-label {
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size, 0.8125rem);
}

.export-data-error {
  padding: 0.5rem 0.75rem;
  border-radius: 0.5rem;
  border: 1px solid var(--danger-color);
  color: var(--danger-color);
  font-size: var(--type-secondary-size, 0.8125rem);
}

.export-data-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--spacing-2, 0.5rem);
}
</style>
