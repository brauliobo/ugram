<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import {toastNew} from '@components/toast';
import ActiveSessionRow from '@components/vueTabs/ActiveSessionRow.vue';
import ActiveSessionsConfirmDialog from '@components/vueTabs/ActiveSessionsConfirmDialog.vue';
import {getActiveSessionPeerTitle} from '@components/vueTabs/activeSessionsPeerTitle';
import {createActiveWebSessionsController} from '@components/vueTabs/activeWebSessionsController';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {createManagerAccess} from '@/vue/adapters/managers';
import usePeers from '@/vue/composables/usePeers';

const props = defineProps({
  authorizations: {type: Array, required: true},
  managers: {type: Object, required: false},
  onError: {type: Function, required: false},
  peersAdapter: {type: Object, required: false},
  tab: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref({rows: [], isResetting: false});
const dialog = ref({open: false});
const dialogBusy = ref(false);
const {peer} = usePeers({adapter: props.peersAdapter});
const selectedPeer = peer(() => dialog.value.row?.peerId);
let unsubscribe;
let controller;

i18n.subscribe(() => languageVersion.value++, lifecycle);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function showError(error) {
  if(props.onError) props.onError({error, langPackKey: 'Error.AnError'});
  else toastNew({langPackKey: 'Error.AnError'});
}

function confirmAndTerminateAll() {
  if(!snapshot.value.isResetting) dialog.value = {mode: 'all', open: true};
}

function confirmAndTerminate(row) {
  if(!row.disabled) dialog.value = {mode: 'single', open: true, row};
}

async function confirmTermination() {
  if(dialogBusy.value || !controller) return;
  dialogBusy.value = true;
  if(dialog.value.mode === 'all') await controller.terminateAll();
  else if(dialog.value.row) await controller.terminate(dialog.value.row);
  dialogBusy.value = false;
  dialog.value = {open: false};
}

function closeDialog() {
  if(!dialogBusy.value) dialog.value = {open: false};
}

const dialogDescription = computed(() => {
  if(dialog.value.mode === 'all') return t('AreYouSureWebSessions');
  const row = dialog.value.row;
  const title = getActiveSessionPeerTitle(selectedPeer.value, row?.peerId, {t});
  return t('TerminateWebSessionText', [title]);
});
const dialogTestId = computed(() => dialog.value.mode === 'all' ? 'active-web-sessions-terminate-all-dialog' : 'active-web-sessions-terminate-dialog');
const dialogTitle = computed(() => t(dialog.value.mode === 'all' ? 'AreYouSureSessionsTitle' : 'AreYouSureSessionTitle'));

onMounted(() => {
  props.tab.container.classList.add('active-sessions-container');
  const managerAccess = props.managers ? undefined : createManagerAccess();
  controller = createActiveWebSessionsController({
    authorizations: props.authorizations,
    managers: props.managers || {
      seamlessLoginManager: managerAccess.get('appSeamlessLoginManager')
    },
    onClose: props.tab.close,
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
div.active-web-sessions-settings(data-testid="active-web-sessions-settings")
  .sidebar-left-section-container(data-testid="active-web-sessions-clear-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          button.btn-primary.btn-transparent.danger(
            type="button"
            data-testid="active-web-sessions-terminate-all"
            :disabled="snapshot.isResetting"
            :aria-busy="snapshot.isResetting"
            @click="confirmAndTerminateAll"
          )
            span.tgico.button-icon(aria-hidden="true") {{ getIconContent('stop') }}
            | {{ t('TerminateAllWebSessions') }}
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('ClearOtherWebSessionsHelp') }}

  .sidebar-left-section-container(data-testid="active-web-sessions-other-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('OtherWebSessions') }}
          ActiveSessionRow(
            v-for="row in snapshot.rows"
            :key="row.id"
            :row="row"
            :middleware="props.tab.middleware"
            :avatar-size="48"
            @activate="confirmAndTerminate"
          )
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('TerminateWebSessionInfo') }}

  ActiveSessionsConfirmDialog(
    :open="dialog.open"
    :busy="dialogBusy"
    :title="dialogTitle"
    :description="dialogDescription"
    :confirm-label="t('Disconnect')"
    :cancel-label="t('Cancel')"
    :test-id="dialogTestId"
    @close="closeDialog"
    @confirm="confirmTermination"
  )
</template>
