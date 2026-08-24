<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onBeforeUnmount, onMounted, ref } from 'vue';
import PeerTitle from '@components/peerTitle';
import { toastNew } from '@components/toast';
import { getIconContent } from '@components/icon';
import ActiveSessionRow from '@components/vueTabs/ActiveSessionRow.vue';
import { createActiveSessionsContextMenu } from '@components/vueTabs/activeSessionsContextMenu';
import { createActiveSessionsController } from '@components/vueTabs/activeSessionsController';
import { createAdapterLifecycle, createI18nAdapter } from '@/vue/adapters';
import { createManagerAccess } from '@/vue/adapters/managers';
const props = defineProps({
    tab: { type: Object, required: true },
    authorizations: { type: Array, required: true },
    connectedBot: { type: Object, required: false },
    managers: { type: Object, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const isTerminatingAll = ref(false);
const snapshot = ref({ rows: [] });
let unsubscribe;
let controller;
let contextMenu;
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function showError(error) {
    if ((error === null || error === void 0 ? void 0 : error.type) === 'FRESH_RESET_AUTHORISATION_FORBIDDEN') {
        toastNew({ langPackKey: 'RecentSessions.Error.FreshReset' });
    }
    else {
        toastNew({ langPackKey: 'Error.AnError' });
    }
}
function requestTerminate(row) {
    if (!row.interactive)
        return;
    void showSingleTermination(row);
}
function showSingleTermination(row) {
    return __awaiter(this, void 0, void 0, function* () {
        const [{ default: PopupElement }, { default: PopupPeer }] = yield Promise.all([
            import('@components/popups'),
            import('@components/popups/peer')
        ]);
        if (lifecycle.disposed)
            return;
        PopupElement.createPopup(PopupPeer, 'revoke-session', {
            buttons: [{
                    langKey: 'Terminate',
                    isDanger: true,
                    callback: () => {
                        void (row.kind === 'connectedBot' ? controller.terminateConnectedBot(row) : controller.terminateAuthorization(row));
                    }
                }],
            titleLangKey: 'AreYouSureSessionTitle',
            descriptionLangKey: 'TerminateSessionText'
        }).show();
    });
}
function showAllTermination() {
    return __awaiter(this, void 0, void 0, function* () {
        const [{ default: PopupElement }, { default: PopupPeer }] = yield Promise.all([
            import('@components/popups'),
            import('@components/popups/peer')
        ]);
        if (lifecycle.disposed)
            return;
        const connectedBot = snapshot.value.connectedBot;
        const connectedBotTitle = connectedBot && new PeerTitle({
            peerId: connectedBot.bot_id.toPeerId(false),
            username: true
        });
        const terminateConnectedBotKey = 'ChatAutomation.TerminateConnectedBot';
        PopupElement.createPopup(PopupPeer, 'revoke-session', {
            buttons: [{
                    langKey: 'Terminate',
                    isDanger: true,
                    callback: (_event, selectedCheckboxes) => {
                        isTerminatingAll.value = true;
                        const terminateConnectedBot = !!connectedBot && (selectedCheckboxes === null || selectedCheckboxes === void 0 ? void 0 : selectedCheckboxes.has(terminateConnectedBotKey));
                        void controller.terminateAll(terminateConnectedBot).finally(() => {
                            isTerminatingAll.value = false;
                        });
                    }
                }],
            titleLangKey: 'AreYouSureSessionsTitle',
            descriptionLangKey: 'AreYouSureSessions',
            checkboxes: connectedBot ? [{
                    text: terminateConnectedBotKey,
                    textArgs: [connectedBotTitle.element]
                }] : undefined
        }).show();
    });
}
function activateRow(row) {
    if (!row.interactive)
        return;
    if (row.kind === 'connectedBot') {
        if (row.connectedBot)
            props.tab.openConnectedBot(row.connectedBot);
        return;
    }
    requestTerminate(row);
}
function openContextMenu(event, row) {
    if (row.kind === 'authorization' || row.kind === 'connectedBot') {
        contextMenu === null || contextMenu === void 0 ? void 0 : contextMenu.open(event, row);
    }
}
onMounted(() => {
    props.tab.container.classList.add('active-sessions-container');
    const managerAccess = props.managers ? undefined : createManagerAccess();
    controller = createActiveSessionsController({
        authorizations: props.authorizations,
        connectedBot: props.connectedBot,
        managers: props.managers || {
            accountManager: managerAccess.get('appAccountManager'),
            businessManager: managerAccess.get('appBusinessManager')
        },
        onRequestTerminate: requestTerminate,
        onError: showError
    });
    contextMenu = createActiveSessionsContextMenu(requestTerminate);
    unsubscribe = controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    });
});
onBeforeUnmount(() => {
    unsubscribe === null || unsubscribe === void 0 ? void 0 : unsubscribe();
    contextMenu === null || contextMenu === void 0 ? void 0 : contextMenu.dispose();
    contextMenu = undefined;
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    props.tab.container.classList.remove('active-sessions-container');
    lifecycle.dispose();
});</script>

<template lang="pug">
div.active-sessions-settings(data-testid="active-sessions-settings")
  .sidebar-left-section-container(v-if="snapshot.current" data-testid="active-sessions-current-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('CurrentSession') }}
          ActiveSessionRow(:row="snapshot.current" :middleware="props.tab.middleware" @activate="activateRow" @contextmenu="openContextMenu")
          button.btn-primary.btn-transparent.danger(
            v-if="snapshot.rows.length"
            type="button"
            data-testid="active-sessions-terminate-all"
            :disabled="isTerminatingAll"
            :aria-busy="isTerminatingAll"
            @click="showAllTermination"
          )
            span.tgico.button-icon {{ getIconContent('stop') }}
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
</template>
