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
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { getIconContent } from '@components/icon';
import { toastNew } from '@components/toast';
import ActiveSessionRow from '@components/vueTabs/ActiveSessionRow.vue';
import { createActiveWebSessionsController } from '@components/vueTabs/activeWebSessionsController';
import { createAdapterLifecycle, createI18nAdapter } from '@/vue/adapters';
import { createManagerAccess } from '@/vue/adapters/managers';
const props = defineProps({
    tab: { type: Object, required: true },
    authorizations: { type: Array, required: true },
    managers: { type: Object, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref({ rows: [], isResetting: false });
let unsubscribe;
let controller;
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function showError() {
    toastNew({ langPackKey: 'Error.AnError' });
}
function confirmAndTerminateAll() {
    return __awaiter(this, void 0, void 0, function* () {
        const { default: confirmationPopup } = yield import('@components/confirmationPopup');
        if (lifecycle.disposed)
            return;
        try {
            yield confirmationPopup({
                descriptionLangKey: 'AreYouSureWebSessions',
                button: {
                    langKey: 'Disconnect',
                    isDanger: true
                }
            });
        }
        catch (_a) {
            return;
        }
        void controller.terminateAll();
    });
}
function confirmAndTerminate(row) {
    return __awaiter(this, void 0, void 0, function* () {
        const peerTitle = yield wrapPeerTitle({ peerId: row.peerId });
        if (lifecycle.disposed)
            return;
        const { default: confirmationPopup } = yield import('@components/confirmationPopup');
        try {
            yield confirmationPopup({
                descriptionLangKey: 'TerminateWebSessionText',
                descriptionLangArgs: [peerTitle],
                button: {
                    langKey: 'Disconnect',
                    isDanger: true
                }
            });
        }
        catch (_a) {
            return;
        }
        void controller.terminate(row);
    });
}
function activateRow(row) {
    void confirmAndTerminate(row);
}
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
    unsubscribe = controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    });
});
onBeforeUnmount(() => {
    unsubscribe === null || unsubscribe === void 0 ? void 0 : unsubscribe();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    props.tab.container.classList.remove('active-sessions-container');
    lifecycle.dispose();
});</script>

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
