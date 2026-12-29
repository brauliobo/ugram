<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {toastNew} from '@components/toast';
import {getIconContent} from '@components/icon';
import ActiveSessionRow from '@components/vueTabs/ActiveSessionRow.vue';
import ActiveSessionsConfirmDialog from '@components/vueTabs/ActiveSessionsConfirmDialog.vue';
import ActiveSessionsContextMenu from '@components/vueTabs/ActiveSessionsContextMenu.vue';
import {getActiveSessionPeerTitle} from '@components/vueTabs/activeSessionsPeerTitle';
import {
  AUTHORIZATION_TTL_OPTIONS,
  createActiveSessionsController
} from '@components/vueTabs/activeSessionsController';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {createManagerAccess} from '@/vue/adapters/managers';
import usePeers from '@/vue/composables/usePeers';

const props = defineProps({
  authorizations: {type: Array, required: true},
  authorizationTtlDays: {type: Number, required: false},
  connectedBot: {type: Object, required: false},
  eventSource: {type: Object, required: false},
  managers: {type: Object, required: false},
  onError: {type: Function, required: false},
  peersAdapter: {type: Object, required: false},
  tab: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref({
  authorizationTtlDays: null,
  isLoadingTtl: false,
  isSavingTtl: false,
  isTerminatingAll: false,
  rows: []
});
const dialog = ref({open: false});
const dialogBusy = ref(false);
const contextMenu = ref({open: false, position: {x: 0, y: 0}});
const {peer} = usePeers({adapter: props.peersAdapter});
const connectedBotPeer = peer(() => snapshot.value.connectedBot?.bot_id.toPeerId(false));
let unsubscribe;
let controller;

i18n.subscribe(() => languageVersion.value++, lifecycle);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function showError(error) {
  const langPackKey = error?.type === 'FRESH_RESET_AUTHORISATION_FORBIDDEN' ?
    'RecentSessions.Error.FreshReset' :
    'Error.AnError';
  if(props.onError) props.onError({error, langPackKey});
  else toastNew({langPackKey});
}

function closeDialog() {
  if(!dialogBusy.value) dialog.value = {open: false};
}

function requestTerminate(row) {
  if(!row.interactive || row.disabled) return;
  contextMenu.value = {...contextMenu.value, open: false};
  dialog.value = {mode: 'single', open: true, row};
}

function showAllTermination() {
  if(snapshot.value.isTerminatingAll) return;
  dialog.value = {mode: 'all', open: true};
}

async function confirmTermination(terminateConnectedBot) {
  if(dialogBusy.value || !controller) return;
  dialogBusy.value = true;
  const currentDialog = dialog.value;
  if(currentDialog.mode === 'all') {
    await controller.terminateAll(terminateConnectedBot);
  } else if(currentDialog.row?.kind === 'connectedBot') {
    await controller.terminateConnectedBot(currentDialog.row);
  } else if(currentDialog.row) {
    await controller.terminateAuthorization(currentDialog.row);
  }
  dialogBusy.value = false;
  dialog.value = {open: false};
}

function activateRow(row) {
  if(!row.interactive || row.disabled) return;
  if(row.kind === 'connectedBot') {
    if(row.connectedBot) props.tab.openConnectedBot(row.connectedBot);
    return;
  }
  requestTerminate(row);
}

function openContextMenu(event, row) {
  if(!row.interactive || row.disabled) return;
  event.preventDefault();
  event.stopPropagation();
  contextMenu.value = {
    open: true,
    position: {x: event.clientX, y: event.clientY},
    row
  };
}

function terminateContextRow() {
  const row = contextMenu.value.row;
  contextMenu.value = {...contextMenu.value, open: false};
  if(row) requestTerminate(row);
}

async function onTtlChange(event) {
  if(!controller) return;
  const days = Number(event?.target?.value);
  await controller.setAuthorizationTtl(days);
}

const dialogTitle = computed(() => t(dialog.value.mode === 'all' ? 'AreYouSureSessionsTitle' : 'AreYouSureSessionTitle'));
const dialogDescription = computed(() => t(dialog.value.mode === 'all' ? 'AreYouSureSessions' : 'TerminateSessionText'));
const dialogTestId = computed(() => dialog.value.mode === 'all' ? 'active-sessions-terminate-all-dialog' : 'active-sessions-terminate-dialog');
const connectedBotPeerId = computed(() => snapshot.value.connectedBot?.bot_id.toPeerId(false));
const connectedBotCheckboxLabel = computed(() => {
  if(dialog.value.mode !== 'all' || !connectedBotPeerId.value) return;
  const title = getActiveSessionPeerTitle(connectedBotPeer.value, connectedBotPeerId.value, {t, username: true});
  return t('ChatAutomation.TerminateConnectedBot', [title]);
});
const ttlOptions = computed(() => {
  const currentDays = snapshot.value.authorizationTtlDays;
  if(currentDays && !AUTHORIZATION_TTL_OPTIONS.some((option) => option.days === currentDays)) {
    return [...AUTHORIZATION_TTL_OPTIONS, {days: currentDays, label: `${currentDays} days`}];
  }
  return AUTHORIZATION_TTL_OPTIONS;
});
const selectedTtlValue = computed(() => {
  return snapshot.value.authorizationTtlDays ? String(snapshot.value.authorizationTtlDays) : '';
});
const ttlDisabled = computed(() => snapshot.value.isLoadingTtl || snapshot.value.isSavingTtl);

onMounted(() => {
  props.tab.container.classList.add('active-sessions-container');
  const managerAccess = props.managers ? undefined : createManagerAccess();
  controller = createActiveSessionsController({
    authorizations: props.authorizations,
    authorizationTtlDays: props.authorizationTtlDays,
    connectedBot: props.connectedBot,
    eventSource: props.eventSource,
    managers: props.managers || {
      accountManager: managerAccess.get('appAccountManager'),
      businessManager: managerAccess.get('appBusinessManager')
    },
    onError: showError
  });
  unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
});

onBeforeUnmount(() => {
  unsubscribe?.();
  controller?.dispose();
  props.tab.container.classList.remove('active-sessions-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.active-sessions-settings(data-testid="active-sessions-settings")
  .sidebar-left-section-container(v-if="snapshot.current" data-testid="active-sessions-current-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('CurrentSession') }}
          ActiveSessionRow(
            :row="snapshot.current"
            :middleware="props.tab.middleware"
            @activate="activateRow"
            @contextmenu="openContextMenu"
          )
          button.btn-primary.btn-transparent.danger(
            v-if="snapshot.rows.length"
            type="button"
            data-testid="active-sessions-terminate-all"
            :disabled="snapshot.isTerminatingAll"
            :aria-busy="snapshot.isTerminatingAll"
            @click="showAllTermination"
          )
            span.tgico.button-icon(aria-hidden="true") {{ getIconContent('stop') }}
            | {{ t('TerminateAllSessions') }}
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('ClearOtherSessionsHelp') }}

  .sidebar-left-section-container(v-if="snapshot.rows.length" data-testid="active-sessions-other-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('OtherSessions') }}
          ActiveSessionRow(
            v-for="row in snapshot.rows"
            :key="row.id"
            :row="row"
            :middleware="props.tab.middleware"
            @activate="activateRow"
            @contextmenu="openContextMenu"
          )
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('SessionsListInfo') }}

  .sidebar-left-section-container(data-testid="active-sessions-ttl-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name Automatically terminate old sessions
          .row.no-subtitle.active-sessions-ttl-row
            .row-title-row.row-row
              label.row-title(for="active-sessions-ttl-select") If inactive for
              .row-title.row-title-right
                select#active-sessions-ttl-select.active-sessions-ttl-select(
                  data-testid="active-sessions-ttl-select"
                  aria-label="If inactive for"
                  :value="selectedTtlValue"
                  :disabled="ttlDisabled"
                  :aria-busy="ttlDisabled"
                  @change="onTtlChange"
                )
                  option(v-if="!selectedTtlValue" value="" disabled :selected="!selectedTtlValue") {{ t('Loading') }}
                  option(
                    v-for="option in ttlOptions"
                    :key="option.days"
                    :value="String(option.days)"
                    :selected="String(option.days) === selectedTtlValue"
                  ) {{ option.label }}
    .sidebar-left-section-caption.sidebar-left-section-content Sessions inactive for longer than the selected period will be automatically logged out.

  ActiveSessionsContextMenu(
    :open="contextMenu.open"
    :position="contextMenu.position"
    :terminate-label="t('Terminate')"
    @close="contextMenu = {...contextMenu, open: false}"
    @terminate="terminateContextRow"
  )
  ActiveSessionsConfirmDialog(
    :open="dialog.open"
    :busy="dialogBusy"
    :title="dialogTitle"
    :description="dialogDescription"
    :confirm-label="t('Terminate')"
    :cancel-label="t('Cancel')"
    :test-id="dialogTestId"
    :checkbox-label="connectedBotCheckboxLabel"
    @close="closeDialog"
    @confirm="confirmTermination"
  )
</template>

<style lang="scss" scoped>
.active-sessions-ttl-row {
  padding-inline: var(--ds-space-4);
}

.active-sessions-ttl-select {
  appearance: none;
  background-color: var(--ds-surface-chip);
  color: var(--ds-accent-telegram);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-md);
  padding: var(--ds-space-1-5) var(--ds-space-3);
  font-family: var(--ds-font-sans);
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) ease, border-color var(--ds-duration-fast) ease;

  &:hover:not(:disabled) {
    background-color: var(--ds-surface-chip-hover);
    border-color: var(--ds-border-strong);
  }

  &:focus-visible {
    outline: none;
    box-shadow: var(--ds-ring-accent);
  }

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
}
</style>
