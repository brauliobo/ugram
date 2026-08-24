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
import { createManagerAccess } from '@/vue/adapters';
import RecentCallsList from '@components/sidebarLeft/tabs/RecentCallsList.vue';
import CreateCallEntry from '@components/sidebarLeft/tabs/CreateCallEntry.vue';
import { getCallPeerId, canRedialCall, startCallForPeer } from '@components/sidebarLeft/tabs/callsModel';
import { showContactPickerPopup } from '@components/popups/pickUser';
import appImManager from '@lib/appImManager';
const props = defineProps({
    tab: { type: Object, required: true }
});
const messages = ref([]);
const manager = createManagerAccess(props.tab.managers).get('appCallsManager');
let offsetId = 0;
let isLoading = false;
let isEnd = false;
function loadMore() {
    return __awaiter(this, void 0, void 0, function* () {
        if (isLoading || isEnd)
            return;
        isLoading = true;
        try {
            const result = yield manager.getCallHistory(offsetId);
            messages.value.push(...result.messages);
            offsetId = result.nextOffsetId || offsetId;
            isEnd = result.isEnd || !result.nextOffsetId;
        }
        finally {
            isLoading = false;
        }
    });
}
function redial(message) {
    const peerId = getCallPeerId(message);
    if (canRedialCall(message)) {
        startCallForPeer(peerId, (userId) => {
            void appImManager.callUser(userId, 'voice');
        });
    }
}
function startCall(peerId) {
    startCallForPeer(peerId, (userId) => {
        void appImManager.callUser(userId, 'voice');
    });
}
function createCall() {
    void showContactPickerPopup().then(startCall).catch(() => { });
}
onMounted(() => {
    props.tab.container.id = 'calls-container';
    props.tab.scrollable.onScrolledBottom = loadMore;
    void loadMore();
});
onBeforeUnmount(() => {
    props.tab.scrollable.onScrolledBottom = null;
});</script>

<template lang="pug">
div.calls-tab(data-testid="calls-tab")
  CreateCallEntry(:on-create="createCall")
  RecentCallsList(:messages="messages" :on-redial="redial")
</template>
