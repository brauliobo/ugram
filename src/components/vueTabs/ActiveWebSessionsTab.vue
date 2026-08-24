<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {Middleware} from '@helpers/middleware';
import type {WebAuthorization} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {getIconContent} from '@components/icon';
import {toastNew} from '@components/toast';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import ActiveSessionRow from '@components/vueTabs/ActiveSessionRow.vue';
import {
  createActiveWebSessionsController,
  type ActiveWebSessionsController,
  type ActiveWebSessionsManagers,
  type ActiveWebSessionsSnapshot
} from '@components/vueTabs/activeWebSessionsController';
import type {ActiveWebSessionRow} from '@components/vueTabs/activeSessionsModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {createManagerAccess} from '@/vue/adapters/managers';

export type ActiveWebSessionsTabBridge = VueTabBridge & {
  container: HTMLElement,
  middleware: Middleware
};

const props = defineProps<{
  tab: ActiveWebSessionsTabBridge,
  authorizations: WebAuthorization[],
  managers?: ActiveWebSessionsManagers
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref<ActiveWebSessionsSnapshot>({rows: [], isResetting: false});
let unsubscribe: (() => void) | undefined;
let controller: ActiveWebSessionsController;

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function showError() {
  toastNew({langPackKey: 'Error.AnError'});
}

async function confirmAndTerminateAll() {
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  if(lifecycle.disposed) return;

  try {
    await confirmationPopup({
      descriptionLangKey: 'AreYouSureWebSessions',
      button: {
        langKey: 'Disconnect',
        isDanger: true
      }
    });
  } catch{
    return;
  }

  void controller.terminateAll();
}

async function confirmAndTerminate(row: ActiveWebSessionRow) {
  const peerTitle = await wrapPeerTitle({peerId: row.peerId});
  if(lifecycle.disposed) return;

  const {default: confirmationPopup} = await import('@components/confirmationPopup');

  try {
    await confirmationPopup({
      descriptionLangKey: 'TerminateWebSessionText',
      descriptionLangArgs: [peerTitle],
      button: {
        langKey: 'Disconnect',
        isDanger: true
      }
    });
  } catch{
    return;
  }

  void controller.terminate(row);
}

function activateRow(row: ActiveWebSessionRow) {
  void confirmAndTerminate(row);
}

onMounted(() => {
  props.tab.container.classList.add('active-sessions-container');
  const managerAccess = props.managers ? undefined : createManagerAccess();
  controller = createActiveWebSessionsController({
    authorizations: props.authorizations,
    managers: props.managers || {
      seamlessLoginManager: managerAccess!.get('appSeamlessLoginManager')
    },
    onClose: props.tab.close,
    onError: showError
  });
  unsubscribe = controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  });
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
            span.tgico.button-icon {{ getIconContent('stop') }}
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
            @activate="activateRow"
          )
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('TerminateWebSessionInfo') }}
</template>
