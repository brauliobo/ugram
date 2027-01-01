<script setup>
import {toastNew} from '@components/toast';
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import usePeers from '@/vue/composables/usePeers';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import Icon from '@/vue/common/display/Icon.vue';
import Row from '@/vue/common/layout/Row.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';
import {createChatInviteLinksController} from '@components/vueTabs/inviteLinksModel';
import backend from '@backend';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    navigation: {type: Object, required: false},
    actions: {type: Object, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const {adapter: peersAdapter} = usePeers();
const peerRevision = ref(0);
const languageVersion = ref(0);
const snapshot = shallowRef({
    isLoading: false,
    isSaving: false,
    filter: '',
    active: [],
    revoked: [],
    admins: []
});
const filter = ref('');
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function adminTitle(admin) {
    peerRevision.value;
    const peer = peersAdapter.getPeer(admin.id) || admin.peer;
    return getPeerDisplayName(peer);
}
const controller = createChatInviteLinksController({
    payload: props.payload,
    onUpdate: async(invite) => {
        var _a, _b;
        await ((_b = (_a = props.actions) === null || _a === void 0 ? void 0 : _a.editLink) === null || _b === void 0 ? void 0 : _b.call(_a, invite));
    }
});
const activeRows = computed(() => controller.getVisibleRows(snapshot.value.active));
const revokedRows = computed(() => controller.getVisibleRows(snapshot.value.revoked));
function updateFilter(value) {
    const nextValue = typeof value === 'string' ? value : value.currentTarget.value;
    filter.value = nextValue;
    controller.setFilter(nextValue);
}
function rowStatus(row) {
    if(row.revoked)
        return t('ExportedInvitation.Status.Revoked');
    if(row.expired)
        return t('ExportedInvitation.Status.Expired');
    if(row.remaining !== undefined)
        return `${row.joined}/${backend.model.chatInvite.linkDetails(row.invite)?.usageLimit}`;
    return row.joined ? t('InviteLink.JoinedNew', [row.joined]) : t('Chat.VoiceChat.JoinLink.Participants_ZeroValueHolder');
}
function openInvite(invite) {
    void props.navigation.openInvite(invite).catch(() => toastNew({langPackKey: 'Error.AnError'}));
}
function createInvite() {
    var _a, _b;
    void ((_b = (_a = props.navigation) === null || _a === void 0 ? void 0 : _a.createInvite) === null || _b === void 0 ? void 0 : _b.call(_a));
}
function editInvite(invite) {
    var _a, _b, _c;
    if((_a = props.actions) === null || _a === void 0 ? void 0 : _a.editLink) {
        void props.actions.editLink(invite);
        return;
    }
    void ((_c = (_b = props.navigation) === null || _b === void 0 ? void 0 : _b.openEditor) === null || _c === void 0 ? void 0 : _c.call(_b, invite));
}
function revokeInvite(invite) {
    var _a;
    if((_a = props.actions) === null || _a === void 0 ? void 0 : _a.revokeLink) {
        void props.actions.revokeLink(invite);
        return;
    }
    void controller.revokeInvite(invite);
}
function deleteInvite(invite) {
    var _a;
    if((_a = props.actions) === null || _a === void 0 ? void 0 : _a.deleteLink) {
        void props.actions.deleteLink(invite);
        return;
    }
    void controller.deleteInvite(invite);
}
function deleteAllRevoked() {
    void controller.deleteAllRevoked();
}
function onRefresh() {
    void controller.load({fresh: true});
}
let unsubscribe;
peersAdapter.subscribe(() => {
    peerRevision.value++;
}, lifecycle);
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('chat-folders-container', 'chat-discussion-container', 'chat-invite-links-container');
    props.tab.eventListener.addEventListener('refresh', onRefresh);
    unsubscribe = controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    });
    void controller.load();
});
onBeforeUnmount(() => {
    props.tab.eventListener.removeEventListener('refresh', onRefresh);
    unsubscribe === null || unsubscribe === void 0 ? void 0 : unsubscribe();
    controller.dispose();
    props.tab.container.classList.remove('chat-folders-container', 'chat-discussion-container', 'chat-invite-links-container');
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.chat-invite-links-tab(data-testid="chat-invite-links-tab" :data-ready="!snapshot.isLoading")
  .input-wrapper.chat-invite-links-filter
    SearchInput(
      :model-value="filter"
      input-test-id="chat-invite-links-filter"
      :placeholder="t('SearchPlaceholder')"
      :aria-label="t('SearchPlaceholder')"
      @update:model-value="updateFilter"
    )
  .sidebar-left-section-container(v-if="snapshot.primaryInvite")
    .sidebar-left-section
      .sidebar-left-section-content
        Row(
          clickable
          single-line
          :title="snapshot.primaryInvite.title || snapshot.primaryInvite.link"
          :subtitle="snapshot.primaryInvite.link"
          test-id="chat-invite-links-primary"
          @click="openInvite(snapshot.primaryInvite)"
        )
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        button.btn-primary.btn-transparent.primary(type="button" data-testid="chat-invite-links-create" @click="createInvite")
          Icon(name="plus" size="lg")
          | {{ t('CreateNewLink') }}
  .sidebar-left-section-container(data-testid="chat-invite-links-active")
    SectionHeader(:title="t('InviteLinks.Additional')")
    .sidebar-left-section-content
      Row.chat-invite-link-row(
        v-for="row in activeRows"
        :key="row.invite.link"
        clickable
        single-line
        :title="row.title"
        :subtitle="rowStatus(row)"
        :test-id="`chat-invite-link-row-${row.invite.link}`"
        @click="openInvite(row.invite)"
      )
        template(#actions="")
          .chat-invite-link-actions
            button.btn-transparent.btn-control-small.primary(type="button" data-testid="chat-invite-link-edit" @click="editInvite(row.invite)") {{ t('InviteLinks.Edit') }}
            button.btn-transparent.btn-control-small.danger(type="button" data-testid="chat-invite-link-revoke" @click="revokeInvite(row.invite)") {{ t('RevokeLink') }}
      StateBlock(v-if="!activeRows.length" kind="empty" :message="t('SearchEmptyViewTitle')" compact)
  .sidebar-left-section-container(data-testid="chat-invite-links-revoked")
    SectionHeader(:title="t('RevokedLinks')")
    .sidebar-left-section-content
      button.btn-primary.btn-transparent.danger(type="button" data-testid="chat-invite-links-delete-all" :disabled="!revokedRows.length" @click="deleteAllRevoked") {{ t('DeleteAllRevokedLinks') }}
      Row.chat-invite-link-row(
        v-for="row in revokedRows"
        :key="row.invite.link"
        single-line
        :title="row.title"
        :subtitle="rowStatus(row)"
        :test-id="`chat-invite-link-revoked-${row.invite.link}`"
      )
        template(#trailing="")
          button.btn-transparent.btn-control-small.danger(type="button" data-testid="chat-invite-link-delete" @click="deleteInvite(row.invite)") {{ t('DeleteLink') }}
  .sidebar-left-section-container(v-if="snapshot.admins.length")
    SectionHeader(:title="t('LinksCreatedByOtherAdmins')")
    .sidebar-left-section-content
      Row(
        v-for="admin in snapshot.admins"
        :key="admin.id"
        clickable
        single-line
        :title="adminTitle(admin)"
        :subtitle="t('InviteLinkCount', [admin.invitesCount])"
        :test-id="`chat-invite-links-admin-${admin.id}`"
        @click="props.navigation?.openAdmin?.(admin.id)"
      )
  StateBlock(
    v-if="snapshot.isLoading"
    kind="loading"
    :message="t('Loading')"
    test-id="chat-invite-links-loading"
    compact
  )
</template>
