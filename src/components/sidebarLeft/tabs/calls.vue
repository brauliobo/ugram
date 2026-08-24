<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type ListenerSetter from '@helpers/listenerSetter';
import type {Middleware} from '@helpers/middleware';
import type Scrollable from '@components/scrollable';
import type {AppManagers} from '@lib/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {Message} from '@layer';
import {createManagerAccess} from '@/vue/adapters';
import RecentCallsList from '@components/sidebarLeft/tabs/RecentCallsList.vue';
import CreateCallEntry from '@components/sidebarLeft/tabs/CreateCallEntry.vue';
import {getCallPeerId, canRedialCall, startCallForPeer} from '@components/sidebarLeft/tabs/callsModel';
import {showContactPickerPopup} from '@components/popups/pickUser';
import appImManager from '@lib/appImManager';

export type CallsTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  title: HTMLElement,
  listenerSetter: ListenerSetter,
  middleware: Middleware,
  managers: AppManagers,
  scrollable: Scrollable
};

const props = defineProps<{tab: CallsTabBridge}>();
const messages = ref<Message[]>([]);
const manager = createManagerAccess(props.tab.managers).get('appCallsManager');
let offsetId = 0;
let isLoading = false;
let isEnd = false;

async function loadMore() {
  if(isLoading || isEnd) return;
  isLoading = true;
  try {
    const result = await manager.getCallHistory(offsetId);
    messages.value.push(...result.messages);
    offsetId = result.nextOffsetId || offsetId;
    isEnd = result.isEnd || !result.nextOffsetId;
  } finally {
    isLoading = false;
  }
}

function redial(message: Message): void {
  const peerId = getCallPeerId(message);
  if(canRedialCall(message)) {
    startCallForPeer(peerId, (userId) => {
      void appImManager.callUser(userId, 'voice');
    });
  }
}

function startCall(peerId: PeerId): void {
  startCallForPeer(peerId, (userId) => {
    void appImManager.callUser(userId, 'voice');
  });
}

function createCall(): void {
  void showContactPickerPopup().then(startCall).catch(() => {});
}

onMounted(() => {
  props.tab.container.id = 'calls-container';
  props.tab.scrollable.onScrolledBottom = loadMore;
  void loadMore();
});

onBeforeUnmount(() => {
  props.tab.scrollable.onScrolledBottom = null;
});
</script>

<template lang="pug">
div.calls-tab(data-testid="calls-tab")
  CreateCallEntry(:on-create="createCall")
  RecentCallsList(:messages="messages" :on-redial="redial")
</template>
