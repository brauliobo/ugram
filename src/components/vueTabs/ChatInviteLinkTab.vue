<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {copyTextToClipboard} from '@helpers/clipboard';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import Row from '@/vue/common/layout/Row.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';
import {createChatInviteLinkController} from '@components/vueTabs/inviteLinksModel';
import {openPeerProfile} from '@components/chat/userProfileRouting';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    managers: {type: Object, required: false},
    navigation: {type: Object, required: false}
});
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
    appChatsManager: managerAccess.get('appChatsManager'),
    appChatInvitesManager: managerAccess.get('appChatInvitesManager')
};
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef({rows: [], isLoading: false, isEnd: false, query: ''});
const query = ref('');
let unsubscribe;
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
const controller = createChatInviteLinkController({
    payload: props.payload,
    managers,
    navigation: props.navigation,
    onError: (error) => console.error('chat invite link error', error)
});
const isRequested = computed(() => !!props.payload.chatInvite.requested);
function openPeer(peerId) {
    if(props.navigation?.openPeer) {
        void props.navigation.openPeer(peerId);
        return;
    }
    openPeerProfile(peerId);
}
function copyLink() {
    copyTextToClipboard(props.payload.chatInvite.link);
    void import('@components/toast').then(({toastNew}) => toastNew({langPackKey: 'LinkCopied'}));
}
function shareLink() {
    var _a;
    if((_a = props.payload.actions) === null || _a === void 0 ? void 0 : _a.shareLink) {
        void props.payload.actions.shareLink(props.payload.chatInvite);
        return;
    }
    copyLink();
}
function editLink() {
    var _a, _b, _c;
    if((_a = props.payload.actions) === null || _a === void 0 ? void 0 : _a.editLink) {
        void props.payload.actions.editLink(props.payload.chatInvite);
        return;
    }
    void ((_c = (_b = props.navigation) === null || _b === void 0 ? void 0 : _b.openEditor) === null || _c === void 0 ? void 0 : _c.call(_b, props.payload.chatInvite));
}
function revokeLink() {
    var _a, _b;
    void ((_b = (_a = props.payload.actions) === null || _a === void 0 ? void 0 : _a.revokeLink) === null || _b === void 0 ? void 0 : _b.call(_a, props.payload.chatInvite));
}
function deleteLink() {
    var _a, _b;
    void ((_b = (_a = props.payload.actions) === null || _a === void 0 ? void 0 : _a.deleteLink) === null || _b === void 0 ? void 0 : _b.call(_a, props.payload.chatInvite));
}
function loadMore() {
    void controller.loadMore();
}
function search(value) {
    if(typeof value === 'string') {
        query.value = value;
    }
    void controller.load(query.value);
}
function toggleRequest(peerId, approved) {
    void controller.toggleRequest(peerId, approved);
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('edit-peer-container', 'chat-invite-link-container');
    if(props.tab.title && props.payload.chatInvite.title) {
        props.tab.title.replaceChildren(document.createTextNode(props.payload.chatInvite.title));
    }
    unsubscribe = controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    });
    if(props.payload.chatInvite.usage || props.payload.chatInvite.requested)
        void controller.load();
});
onBeforeUnmount(() => {
    unsubscribe === null || unsubscribe === void 0 ? void 0 : unsubscribe();
    controller.dispose();
    props.tab.container.classList.remove('edit-peer-container', 'chat-invite-link-container');
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.chat-invite-link-tab(data-testid="chat-invite-link-tab")
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        .chat-invite-link-url(data-testid="chat-invite-link-url") {{ payload.chatInvite.link }}
        .chat-invite-link-actions
          button.btn-primary.btn-transparent.primary(type="button" data-testid="chat-invite-link-copy" @click="copyLink") {{ t('CopyLink') }}
          button.btn-primary.btn-transparent.primary(type="button" data-testid="chat-invite-link-share" @click="shareLink") {{ t('ShareLink') }}
          button.btn-primary.btn-transparent.primary(type="button" data-testid="chat-invite-link-edit-detail" @click="editLink") {{ t('InviteLinks.Edit') }}
          button.btn-primary.btn-transparent.danger(v-if="!payload.chatInvite.pFlags.revoked" type="button" data-testid="chat-invite-link-revoke-detail" @click="revokeLink") {{ t('RevokeLink') }}
          button.btn-primary.btn-transparent.danger(v-else="" type="button" data-testid="chat-invite-link-delete-detail" @click="deleteLink") {{ t('DeleteLink') }}
  .sidebar-left-section-caption.sidebar-left-section-content(v-if="payload.chatInvite.title") {{ payload.chatInvite.title }}
  .sidebar-left-section-container(v-if="payload.chatInvite.admin_id")
    .sidebar-left-section
      .sidebar-left-section-content
        Row(
          clickable
          single-line
          :title="t('LinkCreatedeBy')"
          :subtitle="String(payload.chatInvite.date)"
          test-id="chat-invite-link-admin"
          @click="openPeer(payload.chatInvite.admin_id.toPeerId(false))"
        )
  .input-wrapper(v-if="snapshot.rows.length || snapshot.isLoading || isRequested")
    SearchInput(
      :model-value="query"
      input-test-id="chat-invite-link-search"
      :placeholder="t('SearchPlaceholder')"
      :aria-label="t('SearchPlaceholder')"
      @update:model-value="search"
    )
  .sidebar-left-section-container(v-if="snapshot.rows.length || snapshot.isLoading || isRequested")
    SectionHeader(:title="t(isRequested ? 'JoinRequests' : 'PeopleJoined', [payload.chatInvite.requested || payload.chatInvite.usage || 0])")
    .sidebar-left-section-content
      Row.chat-invite-importer-row.is-clickable(
        v-for="row in snapshot.rows"
        :key="row.peerId"
        single-line
        role="button"
        tabindex="0"
        :title="row.title"
        :subtitle="String(row.username || row.date || '')"
        :test-id="`chat-invite-importer-${row.peerId}`"
        @click="openPeer(row.peerId)"
        @keydown.enter.prevent="openPeer(row.peerId)"
        @keydown.space.prevent="openPeer(row.peerId)"
      )
        template(v-if="row.requested" #trailing="")
          .chat-invite-importer-actions
            button.btn-primary.btn-control-small(type="button" :disabled="snapshot.actionPeerId !== undefined" :data-testid="`chat-invite-approve-${row.peerId}`" @click.stop="toggleRequest(row.peerId, true)") {{ t('AddToGroup') }}
            button.btn-transparent.btn-control-small.primary(type="button" :disabled="snapshot.actionPeerId !== undefined" :data-testid="`chat-invite-dismiss-${row.peerId}`" @click.stop="toggleRequest(row.peerId, false)") {{ t('Dismiss') }}
      button.btn-control-small(type="button" data-testid="chat-invite-link-load-more" v-if="snapshot.rows.length && !snapshot.isEnd" :disabled="snapshot.isLoading" @click="loadMore") {{ t('Community.LoadMore') }}
      StateBlock(
        v-if="snapshot.isLoading && !snapshot.rows.length"
        kind="loading"
        :message="t('Loading')"
        test-id="chat-invite-link-loading"
        compact
      )
      StateBlock(
        v-else-if="!snapshot.rows.length && !snapshot.isLoading"
        kind="empty"
        :message="t('SearchEmptyViewTitle')"
        compact
      )
</template>
