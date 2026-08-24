<script setup>var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {computed, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import AvatarEdit from '@components/avatarEdit';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useCommunities from '@/vue/composables/useCommunities';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {createCommunityEditController, getCommunityEditInitialState, getCommunityEditPermissions, getCommunityEditChanges} from '@components/vueTabs/communityManagementModel';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    managers: {type: Object, required: true},
    bridge: {type: Object, required: true},
    navigation: {type: Object, required: true},
    initialSnapshot: {type: Object, required: false},
    notify: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const communitySource = useCommunities({communityId: () => props.payload.communityId});
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef();
const title = ref('');
const savedTitle = ref('');
const mode = ref('all');
const savedMode = ref('all');
const hasAvatarPreview = ref(false);
const uploadAvatar = ref();
const saving = ref(false);
const deleting = ref(false);
const removingPeerId = ref();
const avatarHost = ref();
const linkedPeersHost = ref();
const modeRadioName = 'community-edit-mode';
const joiningPeerIds = new Set();
let avatarCleanup;
let linkedPeersCleanup;
let controller;
const permissions = computed(() => snapshot.value ?
    getCommunityEditPermissions(snapshot.value.community) : {
    canEditInfo: false,
    canManageChats: false,
    canDeleteCommunity: false
});
const changes = computed(() => getCommunityEditChanges({
    title: title.value,
    savedTitle: savedTitle.value,
    mode: mode.value,
    savedMode: savedMode.value,
    hasAvatarPreview: hasAvatarPreview.value,
    permissions: permissions.value,
    saving: saving.value
}));
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function notify(key) {
    if(props.notify) {
        props.notify(key);
        return;
    }
    void import('@components/toast').then(({toastNew}) => toastNew({langPackKey: key}));
}
function initializeSnapshot(next) {
    snapshot.value = next;
    const state = getCommunityEditInitialState(next.community);
    title.value = state.title;
    savedTitle.value = state.savedTitle;
    mode.value = state.mode;
    savedMode.value = state.savedMode;
}
function renderAvatar() {
    avatarCleanup === null || avatarCleanup === void 0 ? void 0 : avatarCleanup();
    if(!avatarHost.value || !snapshot.value)
        return;
    if(permissions.value.canEditInfo) {
        avatarCleanup = props.bridge.renderAvatarEditor({
            target: avatarHost.value,
            avatarEdit,
            community: snapshot.value.community,
            title: title.value,
            hasPreview: hasAvatarPreview.value
        });
    }
    else {
        avatarCleanup = props.bridge.renderAvatar({
            target: avatarHost.value,
            community: snapshot.value.community,
            title: title.value,
            size: 120
        });
    }
}
function renderLinkedPeers() {
    linkedPeersCleanup === null || linkedPeersCleanup === void 0 ? void 0 : linkedPeersCleanup();
    if(!linkedPeersHost.value || !snapshot.value)
        return;
    linkedPeersCleanup = props.bridge.renderPeerList({
        target: linkedPeersHost.value,
        props: {
            avatarSize: 'abitbigger',
            items: snapshot.value.full.linked_peers,
            middleware: props.tab.middleware,
            getPeerId: (linkedPeer) => getPeerId(linkedPeer.peer),
            getContextMenu: (linkedPeer) => permissions.value.canManageChats ? {
                buttons: [{
                        icon: 'crossround',
                        text: 'Community.RemoveChat',
                        onClick: () => void removePeer(linkedPeer)
                    }]
            } : undefined,
            onClick: (linkedPeer) => {
                var _a, _b;
                void ((_b = (_a = props.navigation).openLinkedChat) === null || _b === void 0 ? void 0 : _b.call(_a, {
                    communityId: props.payload.communityId,
                    peerId: getPeerId(linkedPeer.peer),
                    linked: linkedPeer,
                    joiningPeerIds
                }));
            }
        }
    });
}
function removePeer(linkedPeer) {
    return __awaiter(this, void 0, void 0, function* () {
        const peerId = getPeerId(linkedPeer.peer);
        if(removingPeerId.value !== undefined || !props.navigation.removeLinkedChat)
            return;
        removingPeerId.value = peerId;
        try {
            if(yield props.navigation.removeLinkedChat({communityId: props.payload.communityId, peerId})) {
                if(snapshot.value) {
                    snapshot.value = Object.assign(Object.assign({}, snapshot.value), {full: Object.assign(Object.assign({}, snapshot.value.full), {linked_peers: snapshot.value.full.linked_peers.filter((item) => {
                                return getPeerId(item.peer) !== peerId;
                            })})});
                    renderLinkedPeers();
                }
            }
        }
        finally {
            removingPeerId.value = undefined;
        }
    });
}
function openAddChat() {
    var _a, _b;
    void ((_b = (_a = props.navigation).openAddChatToCommunity) === null || _b === void 0 ? void 0 : _b.call(_a, props.payload.communityId));
}
function openAdministrators() {
    var _a, _b;
    void ((_b = (_a = props.navigation).openAdministrators) === null || _b === void 0 ? void 0 : _b.call(_a, props.payload.communityId));
}
function openPendingRequests() {
    var _a, _b;
    void ((_b = (_a = props.navigation).openPendingRequests) === null || _b === void 0 ? void 0 : _b.call(_a, props.payload.communityId));
}
function openRemovedUsers() {
    var _a, _b;
    void ((_b = (_a = props.navigation).openRemovedUsers) === null || _b === void 0 ? void 0 : _b.call(_a, props.payload.communityId));
}
function save() {
    return __awaiter(this, void 0, void 0, function* () {
        if(!changes.value.canSave || saving.value || !controller)
            return;
        saving.value = true;
        try {
            const result = yield controller.save({
                communityId: props.payload.communityId,
                title: title.value,
                savedTitle: savedTitle.value,
                mode: mode.value,
                savedMode: savedMode.value,
                hasAvatarPreview: hasAvatarPreview.value,
                permissions: permissions.value,
                uploadAvatar: uploadAvatar.value
            });
            savedTitle.value = result.savedTitle;
            savedMode.value = result.savedMode;
            if(result.avatarSaved) {
                hasAvatarPreview.value = false;
                uploadAvatar.value = undefined;
            }
            if(!getCommunityEditChanges({
                title: title.value,
                savedTitle: savedTitle.value,
                mode: mode.value,
                savedMode: savedMode.value,
                hasAvatarPreview: hasAvatarPreview.value,
                permissions: permissions.value
            }).dirty) {
                props.tab.close();
            }
        }
        catch(_a) { }
        finally {
            saving.value = false;
        }
    });
}
function deleteCommunity() {
    return __awaiter(this, void 0, void 0, function* () {
        if(deleting.value || !controller)
            return;
        deleting.value = true;
        try {
            yield controller.delete(props.payload.communityId);
        }
        catch(_a) { }
        finally {
            deleting.value = false;
        }
    });
}
const avatarEdit = new AvatarEdit((payload) => {
    if(!permissions.value.canEditInfo)
        return;
    uploadAvatar.value = payload;
    hasAvatarPreview.value = true;
});
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
watch([snapshot, title, hasAvatarPreview, () => permissions.value.canEditInfo], () => {
    renderAvatar();
}, {deep: true});
watch(() => { var _a; return (_a = snapshot.value) === null || _a === void 0 ? void 0 : _a.full.linked_peers; }, renderLinkedPeers, {deep: true});
watch([communitySource.community, communitySource.full], ([community, full]) => {
    if(!community || !full)
        return;
    if(!snapshot.value)
        initializeSnapshot({community, full});
    else
        snapshot.value = {community, full};
}, {flush: 'post'});
onMounted(() => __awaiter(void 0, void 0, void 0, function* () {
    controller = createCommunityEditController({
        communityId: props.payload.communityId,
        managers: props.managers,
        notify,
        close: () => props.tab.close(),
        onError: (error) => console.error('edit community error', error)
    });
    try {
        initializeSnapshot(props.initialSnapshot || (yield controller.load()));
        renderAvatar();
        renderLinkedPeers();
    }
    catch(error) {
        console.error('load community error', error);
    }
}));
onBeforeUnmount(() => {
    avatarCleanup === null || avatarCleanup === void 0 ? void 0 : avatarCleanup();
    linkedPeersCleanup === null || linkedPeersCleanup === void 0 ? void 0 : linkedPeersCleanup();
    avatarEdit.clear();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.community-edit-tab(data-testid="community-edit-tab" :data-ready="snapshot ? 'true' : 'false'")
  Teleport(:to="tab.content")
    button.btn-icon.blue.primary.appear-zoom(
      :class="{'appear-zoom--active': changes.dirty}"
      v-if="changes.dirty"
      type="button"
      :disabled="!changes.canSave"
      data-testid="community-edit-save"
      :aria-label="t('Save')"
      @click="save"
    )
      span.tgico.tgico-check
  template(v-if="snapshot")
    .community-edit-hero(ref="avatarHost" data-testid="community-edit-avatar")
    section.sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          .input-wrapper
            label.input-field-label(for="community-edit-name") {{ t('Community.Name') }}
            input#community-edit-name.input-field-input(
              name="community-name"
              type="text"
              maxlength="128"
              required
              :disabled="!permissions.canEditInfo"
              v-model="title"
              data-testid="community-edit-name"
            )
    section.sidebar-left-section-container(v-if="permissions.canManageChats")
      .sidebar-left-section
        .sidebar-left-section-name {{ t('Community.WhoCanAddChats') }}
        .sidebar-left-section-content(role="radiogroup" :aria-label="t('Community.WhoCanAddChats')")
          label.row.row-clickable.hover-effect.row-with-padding
            input(type="radio" :name="modeRadioName" value="all" v-model="mode" data-testid="community-edit-mode-all")
            .row-title-row.row-row
              .row-title {{ t('Community.AllMembers') }}
          .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.AllMembersInfo') }}
          label.row.row-clickable.hover-effect.row-with-padding
            input(type="radio" :name="modeRadioName" value="admins" v-model="mode" data-testid="community-edit-mode-admins")
            .row-title-row.row-row
              .row-title {{ t('Community.OnlyAdmins') }}
          .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.OnlyAdminsInfo') }}
    section.sidebar-left-section-container
      .sidebar-left-section
        button.row.row-clickable.hover-effect.row-with-padding(type="button" data-testid="community-edit-administrators" @click="openAdministrators")
          span.row-icon.tgico.tgico-admin(aria-hidden="true")
          .row-title-row.row-row
            .row-title {{ t('PeerInfo.Administrators') }}
            .row-title-right {{ snapshot.full.admins_count || 0 }}
        button.row.row-clickable.hover-effect.row-with-padding(v-if="permissions.canManageChats && snapshot.full.peer_link_requests_pending" type="button" data-testid="community-edit-pending" @click="openPendingRequests")
          span.row-icon.tgico.tgico-adduser(aria-hidden="true")
          .row-title-row.row-row
            .row-title {{ t('Community.PendingRequests') }}
            .row-title-right {{ snapshot.full.peer_link_requests_pending }}
        button.row.row-clickable.hover-effect.row-with-padding(type="button" data-testid="community-edit-removed" @click="openRemovedUsers")
          span.row-icon.tgico.tgico-deleteuser(aria-hidden="true")
          .row-title-row.row-row
            .row-title {{ t('ChannelBlockedUsers') }}
            .row-title-right {{ snapshot.full.kicked_count || 0 }}
    section.sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-name {{ t('Community.ChatsCount', [snapshot.full.linked_peers.length]) }}
        .sidebar-left-section-content
          button.row.row-clickable.hover-effect.row-with-padding(v-if="permissions.canManageChats" type="button" data-testid="community-edit-add-chat" @click="openAddChat")
            span.row-icon.tgico.tgico-add(aria-hidden="true")
            .row-title-row.row-row
              .row-title {{ t('Community.AddChat') }}
          div(ref="linkedPeersHost" data-testid="community-edit-linked-peers")
    section.sidebar-left-section-container(v-if="permissions.canDeleteCommunity")
      .sidebar-left-section
        .sidebar-left-section-content
          button.btn-primary.btn-transparent.danger(type="button" :disabled="deleting" data-testid="community-edit-delete" @click="deleteCommunity")
            | {{ t('Community.Delete') }}
</template>
