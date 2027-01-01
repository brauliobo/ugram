<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';

import confirmationPopup, {isConfirmationCanceled} from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import {i18n} from '@lib/langPack';
import Button from '@/vue/common/buttons/Button.vue';
import RecentCallsList from '@components/sidebarLeft/tabs/RecentCallsList.vue';
import CreateCallEntry from '@components/sidebarLeft/tabs/CreateCallEntry.vue';
import {createCallsController} from '@components/sidebarLeft/tabs/callsController';
import {showContactPickerPopup} from '@components/popups/pickUser';
import appImManager from '@lib/appImManager';
import backend from '@backend';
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
const controller = props.controller || createCallsController({
    getCallHistory: (offsetId) => backend.calls.getCallHistory(offsetId),
    clearHistory: (everyone) => backend.calls.clearHistory(everyone),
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
async function clearHistory() {
  try {
    const everyone = await confirmationPopup({
      titleLangKey: 'ClearHistory',
      descriptionLangKey: 'ClearCallLogAlert',
      checkbox: {text: 'ClearCallLogForEveryone'},
      button: {langKey: 'ClearHistory', isDanger: true},
      rejectWithReason: true
    });
    await controller.clearHistory(everyone);
  } catch(error) {
    if(!isConfirmationCanceled(error)) toastNew({langPackKey: 'Error.AnError'});
  }
}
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
  Button(
    v-if="state.messages.length && backend.supports('calls.history')"
    variant="danger"
    size="sm"
    icon="delete"
    :disabled="state.isLoading"
    test-id="clear-call-history"
    @click="clearHistory"
  ) {{ i18n('ClearHistory').textContent }}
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
