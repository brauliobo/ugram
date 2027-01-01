<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {toastNew} from '@components/toast';
import {getIconContent} from '@components/icon';
import ActiveSessionRow from '@components/vueTabs/ActiveSessionRow.vue';
import ActiveSessionsConfirmDialog from '@components/vueTabs/ActiveSessionsConfirmDialog.vue';
import ActiveSessionsContextMenu from '@components/vueTabs/ActiveSessionsContextMenu.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import Select from '@/vue/common/inputs/Select.vue';
import {getActiveSessionPeerTitle} from '@components/vueTabs/activeSessionsPeerTitle';
import {
  ACTIVE_SESSION_ROW_KIND,
  sessionErrorKey
} from '@components/vueTabs/activeSessionsModel';
import {
  AUTHORIZATION_TTL_OPTIONS,
  createActiveSessionsController
} from '@components/vueTabs/activeSessionsController';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

import usePeers from '@/vue/composables/usePeers';
import backend from '@backend';

const props = defineProps({
  authorizations: {type: Object, required: true},
  connectedBot: {type: Object, required: false},
  eventSource: {type: Object, required: false},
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
const {peer} = usePeers();
const connectedBotPeer = peer(() => backend.model.peer.connectedBot(snapshot.value.connectedBot)?.peerId);
let unsubscribe;
let controller;

i18n.subscribe(() => languageVersion.value++, lifecycle);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function showError(error) {
  toastNew({langPackKey: sessionErrorKey(error)});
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
  } else if(currentDialog.row?.kind === ACTIVE_SESSION_ROW_KIND.BUSINESS_BOT) {
    await controller.terminateConnectedBot(currentDialog.row);
  } else if(currentDialog.row) {
    await controller.terminateAuthorization(currentDialog.row);
  }
  dialogBusy.value = false;
  dialog.value = {open: false};
}

function activateRow(row) {
  if(!row.interactive || row.disabled) return;
  if(row.kind === ACTIVE_SESSION_ROW_KIND.BUSINESS_BOT) {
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

async function onTtlChange(value) {
  if(!controller) return;
  const days = Number(value);
  await controller.setAuthorizationTtl(days);
}

const dialogTitle = computed(() => t(dialog.value.mode === 'all' ? 'AreYouSureSessionsTitle' : 'AreYouSureSessionTitle'));
const dialogDescription = computed(() => t(dialog.value.mode === 'all' ? 'AreYouSureSessions' : 'TerminateSessionText'));
const dialogTestId = computed(() => dialog.value.mode === 'all' ? 'active-sessions-terminate-all-dialog' : 'active-sessions-terminate-dialog');
const connectedBotPeerId = computed(() => backend.model.peer.connectedBot(snapshot.value.connectedBot)?.peerId);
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
const ttlSelectOptions = computed(() => ttlOptions.value.map((option) => ({
  value: String(option.days),
  label: option.label
})));
const selectedTtlValue = computed(() => {
  return snapshot.value.authorizationTtlDays ? String(snapshot.value.authorizationTtlDays) : '';
});
const ttlDisabled = computed(() => snapshot.value.isLoadingTtl || snapshot.value.isSavingTtl);

const canLinkDevice = backend.supports('account.linkDevice') && !!navigator.mediaDevices?.getUserMedia;

async function linkDevice() {
  const {scanDevice} = await import('@components/popups/linkDevice');
  scanDevice((session) => controller.addSession(session));
}

onMounted(() => {
  props.tab.container.classList.add('active-sessions-container');

  controller = createActiveSessionsController({
    authorizations: props.authorizations,
    connectedBot: props.connectedBot,
    eventSource: props.eventSource,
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
  StateBlock(
    v-if="!snapshot.current && !snapshot.rows.length"
    kind="loading"
    :message="t('Loading')"
    compact
  )
  .sidebar-left-section-container(v-if="snapshot.current" data-testid="active-sessions-current-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          button.btn-primary.btn-transparent(
            v-if="canLinkDevice"
            type="button"
            data-testid="link-device"
            @click="linkDevice"
          )
            span.tgico.button-icon(aria-hidden="true") {{ getIconContent('qr') }}
            | {{ t('LinkDesktopDevice') }}
          SectionHeader(:title="t('CurrentSession')")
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
          SectionHeader(:title="t('OtherSessions')")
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
          SectionHeader(title="Automatically terminate old sessions")
          .row.no-subtitle.active-sessions-ttl-row
            .row-title-row.row-row
              label.row-title(for="active-sessions-ttl-select") If inactive for
              .row-title.row-title-right
                Select(
                  id="active-sessions-ttl-select"
                  select-test-id="active-sessions-ttl-select"
                  aria-label="If inactive for"
                  :model-value="selectedTtlValue"
                  :options="ttlSelectOptions"
                  :placeholder="t('Loading')"
                  :disabled="ttlDisabled"
                  :aria-busy="ttlDisabled"
                  compact
                  @change="onTtlChange"
                )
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
</style>
