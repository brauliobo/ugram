<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createManagerAccess} from '@/vue/adapters';
import RecentCallsList from '@components/sidebarLeft/tabs/RecentCallsList.vue';
import CreateCallEntry from '@components/sidebarLeft/tabs/CreateCallEntry.vue';
import {createCallsController} from '@components/sidebarLeft/tabs/callsController';
import {showContactPickerPopup} from '@components/popups/pickUser';
import appImManager from '@lib/appImManager';
const props = defineProps({
    tab: {type: Object, required: true},
    controller: {type: Object, default: undefined},
    rowPresenter: {type: Object, default: undefined}
});
const messages = ref([]);
const manager = createManagerAccess(props.tab.managers).get('appCallsManager');
const controller = props.controller || createCallsController({
    getCallHistory: (offsetId) => manager.getCallHistory(offsetId),
    pickContact: showContactPickerPopup,
    startCall: (userId) => appImManager.callUser(userId, 'voice')
});
const unsubscribe = controller.subscribe((state) => {
    messages.value = state.messages;
});
const loadMore = () => controller.loadMore();
const createCall = () => {
    void controller.createCall().catch(() => {});
};
onMounted(() => {
    props.tab.container.id = 'calls-container';
    props.tab.scrollable.onScrolledBottom = loadMore;
    void loadMore();
});
onBeforeUnmount(() => {
    props.tab.scrollable.onScrolledBottom = null;
    unsubscribe();
});
</script>

<template lang="pug">
div.calls-tab(data-testid="calls-tab")
  CreateCallEntry(:on-create="createCall")
  RecentCallsList(:messages="messages" :on-redial="controller.redial" :row-presenter="props.rowPresenter")
</template>
