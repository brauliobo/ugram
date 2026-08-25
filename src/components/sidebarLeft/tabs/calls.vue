<script setup vapor>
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
const state = ref({
    messages: [],
    isLoading: false,
    isEnd: false,
    hasLoaded: false,
    error: undefined,
    isCreatingCall: false
});
const manager = createManagerAccess(props.tab.managers).get('appCallsManager');
const controller = props.controller || createCallsController({
    getCallHistory: (offsetId) => manager.getCallHistory(offsetId),
    pickContact: showContactPickerPopup,
    startCall: (userId) => appImManager.callUser(userId, 'voice')
});
const unsubscribe = controller.subscribe((snapshot) => {
    state.value = snapshot;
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
div.calls-tab(data-testid="calls-tab" :aria-busy="state.isLoading")
  CreateCallEntry(:disabled="state.isCreatingCall" :on-create="createCall")
  RecentCallsList(
    :error="state.error"
    :has-loaded="state.hasLoaded"
    :is-end="state.isEnd"
    :is-loading="state.isLoading"
    :messages="state.messages"
    :middleware="props.tab.middleware"
    :on-load-more="loadMore"
    :on-redial="controller.redial"
    :row-presenter="props.rowPresenter"
  )
</template>
