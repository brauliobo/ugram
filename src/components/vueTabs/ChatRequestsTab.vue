<script setup vapor>import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {formatDate} from '@helpers/date';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import {createChatRequestsController} from '@components/vueTabs/chatRequestsModel';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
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
    return t('RequestedToJoinAt', [formatDate(new Date(timestamp * 1000), {withTime: true, shortMonth: true})]);
}
function openPeer(peerId) {
    if(props.navigation) {
        void props.navigation.openPeer(peerId);
        return;
    }
    void import('@lib/appImManager').then(({default: appImManager}) => {
        appImManager.setInnerPeer({peerId});
    });
}
function toggleRequest(peerId, approved) {
    void controller.toggleRequest(peerId, approved);
}
function onSearchInput(event) {
    search.value = event.currentTarget.value;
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
        if(lifecycle.disposed)
            return;
        isBroadcast.value = value;
        props.tab.title.replaceChildren(document.createTextNode(t(value ? 'SubscribeRequests' : 'MemberRequests')));
    });
    void controller.load();
});
onBeforeUnmount(() => {
    unsubscribe === null || unsubscribe === void 0 ? void 0 : unsubscribe();
    controller.dispose();
    props.tab.container.classList.remove('edit-peer-container', 'chat-members-container', 'chat-requests-container');
    lifecycle.dispose();
});
const actionLabel = computed(() => isBroadcast.value ? 'AddToChannel' : 'AddToGroup');
</script>

<template lang="pug">
div.chat-requests-tab(data-testid="chat-requests-tab")
  .input-wrapper.chat-requests-search
    .input-field
      input.input-field-input(
        v-model="search"
        type="search"
        data-testid="chat-requests-search"
        :placeholder="t('SearchPlaceholder')"
        @input="onSearchInput"
      )
  .chatlist-container(data-testid="chat-requests-list-container")
    ul.chatlist
      li.chatlist-chat.row.row-clickable.hover-effect.row-with-padding.no-wrap(
        v-for="row in snapshot.rows"
        :key="row.peerId"
        :data-peer-id="row.peerId"
        :data-testid="`chat-request-row-${row.peerId}`"
        @click="openPeer(row.peerId)"
      )
        .row-media.row-media-abitbigger
          SessionAvatar(:peer-id="row.peerId" :size="48" :middleware="props.tab.middleware")
        .row-title-row.row-row
          .row-title {{ row.title }}
          .row-subtitle {{ requestedAt(row.date) }}
        .chatlist-chat-buttons
          button.btn-primary.btn-control-small.btn-color-primary(
            type="button"
            :data-testid="`chat-request-add-${row.peerId}`"
            :disabled="snapshot.actionPeerId !== undefined"
            @click.stop="toggleRequest(row.peerId, true)"
          ) {{ t(actionLabel) }}
          button.btn-transparent.btn-control-small.primary(
            type="button"
            :data-testid="`chat-request-dismiss-${row.peerId}`"
            :disabled="snapshot.actionPeerId !== undefined"
            @click.stop="toggleRequest(row.peerId, false)"
          ) {{ t('Dismiss') }}
    .chat-requests-status(v-if="snapshot.isLoading && !snapshot.rows.length" data-testid="chat-requests-loading") {{ t('Loading') }}
    .chat-requests-empty(v-else-if="!snapshot.isLoading && !snapshot.rows.length" data-testid="chat-requests-empty") {{ t('SearchEmptyViewTitle') }}
    button.btn-control-small.chat-requests-load-more(
      v-if="snapshot.rows.length && !snapshot.isEnd"
      type="button"
      data-testid="chat-requests-load-more"
      :disabled="snapshot.isLoading"
      @click="controller.loadMore()"
    ) {{ t('Community.LoadMore') }}
</template>
