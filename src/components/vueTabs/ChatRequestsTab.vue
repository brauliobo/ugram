<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {formatDate} from '@helpers/date';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import {createChatRequestsController} from '@components/vueTabs/chatRequestsModel';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess, toPlainText} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Row from '@/vue/common/layout/Row.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';
import {appImManager} from '@lib/appImManagerInstance';

const props = defineProps({
  tab: {type: Object, required: true},
  chatId: {type: [String, Number], required: true},
  managers: {type: Object, required: false},
  navigation: {type: Object, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess();
const managers = props.managers || {
  appChatInvitesManager: managerAccess.get('appChatInvitesManager'),
  appChatsManager: managerAccess.get('appChatsManager')
};
const snapshot = ref({
  rows: [],
  isLoading: false,
  isEnd: false,
  query: ''
});
const search = ref('');
const isBroadcast = ref(false);
const languageVersion = ref(0);
let unsubscribe;

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function requestedAt(timestamp) {
  return t('RequestedToJoinAt', [toPlainText(formatDate(new Date(timestamp * 1000), {withTime: true, shortMonth: true}))]);
}

function openPeer(peerId) {
  if(props.navigation) {
    void props.navigation.openPeer(peerId);
    return;
  }
  void appImManager.setInnerPeer({peerId});
}

function toggleRequest(peerId, approved) {
  void controller.toggleRequest(peerId, approved);
}

function onSearchInput(value) {
  search.value = typeof value === 'string' ? value : value.currentTarget.value;
  void controller.load(search.value);
}

const controller = createChatRequestsController({
  chatId: props.chatId,
  managers,
  onError: (error) => console.error('chat requests error', error)
});

onMounted(() => {
  props.tab.container.classList.add('edit-peer-container', 'chat-members-container', 'chat-requests-container');
  props.tab.title.replaceChildren(document.createTextNode(t('MemberRequests')));
  unsubscribe = controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
  });
  const onClose = () => {
    props.tab.eventListener.dispatchEvent('finish', controller.getChangedLength());
  };
  props.tab.eventListener.addEventListener('close', onClose, {once: true});
  lifecycle.onDispose(() => props.tab.eventListener.removeEventListener('close', onClose));
  void managers.appChatsManager.isBroadcast(props.chatId).then((value) => {
    if(lifecycle.disposed) return;
    isBroadcast.value = value;
    props.tab.title.replaceChildren(document.createTextNode(t(value ? 'SubscribeRequests' : 'MemberRequests')));
  });
  void controller.load();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  controller.dispose();
  props.tab.container.classList.remove('edit-peer-container', 'chat-members-container', 'chat-requests-container');
  lifecycle.dispose();
});

const actionLabel = computed(() => isBroadcast.value ? 'AddToChannel' : 'AddToGroup');
</script>

<template lang="pug">
Stack.chat-requests-tab(gap="sm" data-testid="chat-requests-tab")
  .chat-requests-search
    SearchInput(
      :model-value="search"
      input-test-id="chat-requests-search"
      :placeholder="t('SearchPlaceholder')"
      :aria-label="t('SearchPlaceholder')"
      @update:model-value="onSearchInput"
    )
  Stack.chat-requests-list(gap="xs" data-testid="chat-requests-list-container")
    .chat-request-row(
      v-for="row in snapshot.rows"
      :key="row.peerId"
      role="button"
      tabindex="0"
      :data-peer-id="row.peerId"
      :data-testid="`chat-request-row-${row.peerId}`"
      @click="openPeer(row.peerId)"
      @keydown.enter.prevent="openPeer(row.peerId)"
      @keydown.space.prevent="openPeer(row.peerId)"
    )
      Row(:title="row.title" :subtitle="requestedAt(row.date)")
        template(#leading="")
          SessionAvatar(:peer-id="row.peerId" :size="48" :middleware="props.tab.middleware")
        template(#trailing="")
          Stack(direction="row" gap="xs" align="center")
            Button(
              variant="primary"
              size="sm"
              :test-id="`chat-request-add-${row.peerId}`"
              :disabled="snapshot.actionPeerId !== undefined"
              @click.stop="toggleRequest(row.peerId, true)"
            ) {{ t(actionLabel) }}
            Button(
              variant="ghost"
              size="sm"
              :test-id="`chat-request-dismiss-${row.peerId}`"
              :disabled="snapshot.actionPeerId !== undefined"
              @click.stop="toggleRequest(row.peerId, false)"
            ) {{ t('Dismiss') }}
    StateBlock(
      v-if="snapshot.isLoading && !snapshot.rows.length"
      kind="loading"
      :message="t('Loading')"
      test-id="chat-requests-loading"
    )
    StateBlock(
      v-else-if="!snapshot.isLoading && !snapshot.rows.length"
      kind="empty"
      :message="t('SearchEmptyViewTitle')"
      test-id="chat-requests-empty"
    )
    .chat-requests-more(v-if="snapshot.rows.length && !snapshot.isEnd")
      Button(
        variant="ghost"
        size="sm"
        full-width
        test-id="chat-requests-load-more"
        :disabled="snapshot.isLoading"
        @click="controller.loadMore()"
      ) {{ t('Community.LoadMore') }}
</template>

<style scoped>
.chat-requests-search {
  padding: var(--ds-space-2) var(--ds-space-3-5);
}

.chat-requests-list {
  padding-inline: var(--ds-space-2);
}

.chat-request-row {
  border-radius: var(--ds-radius-md);
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.chat-request-row:hover,
.chat-request-row:focus-visible {
  background: var(--ds-hover-surface, var(--light-secondary-text-color));
  outline: none;
}

.chat-requests-more {
  padding: var(--ds-space-2) var(--ds-space-3-5);
}
</style>
