<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import type {CommunityPeer} from '@layer';
import type {AvatarEditPayload} from '@components/avatarEdit';
import AvatarEdit from '@components/avatarEdit';
import type {CommunityAddMode} from '@appManagers/utils/communities/communityAddMode';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import type {
  CommunityEditController,
  CommunityEditPermissions,
  CommunityEditSnapshot,
  CommunityManagementManagers,
  CommunityManagementTabBridge,
  CommunityNavigation,
  EditCommunityPayload
} from '@components/vueTabs/communityManagementModel';
import {
  createCommunityEditController,
  getCommunityEditInitialState,
  getCommunityEditPermissions,
  getCommunityEditChanges
} from '@components/vueTabs/communityManagementModel';
import type {CommunityManagementBridge} from '@components/vueTabs/communityManagementBridge';

const props = defineProps<{
  tab: CommunityManagementTabBridge,
  payload: EditCommunityPayload,
  managers: CommunityManagementManagers,
  bridge: CommunityManagementBridge,
  navigation: CommunityNavigation,
  initialSnapshot?: CommunityEditSnapshot,
  notify?: (key: 'Community.Deleted' | 'Error.AnError') => void
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef<CommunityEditSnapshot>();
const title = ref('');
const savedTitle = ref('');
const mode = ref<CommunityAddMode>('all');
const savedMode = ref<CommunityAddMode>('all');
const hasAvatarPreview = ref(false);
const uploadAvatar = ref<AvatarEditPayload>();
const saving = ref(false);
const deleting = ref(false);
const removingPeerId = ref<PeerId>();
const avatarHost = ref<HTMLDivElement>();
const linkedPeersHost = ref<HTMLDivElement>();
const modeRadioName = 'community-edit-mode';
const joiningPeerIds = new Set<PeerId>();
let avatarCleanup: (() => void) | undefined;
let linkedPeersCleanup: (() => void) | undefined;
let controller: CommunityEditController;

const permissions = computed<CommunityEditPermissions>(() => snapshot.value ?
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

function t(key: Parameters<typeof i18nAdapter.t>[0], args?: Parameters<typeof i18nAdapter.t>[1]) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function notify(key: 'Community.Deleted' | 'Error.AnError') {
  if(props.notify) {
    props.notify(key);
    return;
  }
  void import('@components/toast').then(({toastNew}) => toastNew({langPackKey: key}));
}

function initializeSnapshot(next: CommunityEditSnapshot) {
  snapshot.value = next;
  const state = getCommunityEditInitialState(next.community);
  title.value = state.title;
  savedTitle.value = state.savedTitle;
  mode.value = state.mode;
  savedMode.value = state.savedMode;
}

function renderAvatar() {
  avatarCleanup?.();
  if(!avatarHost.value || !snapshot.value) return;
  if(permissions.value.canEditInfo) {
    avatarCleanup = props.bridge.renderAvatarEditor({
      target: avatarHost.value,
      avatarEdit,
      community: snapshot.value.community,
      title: title.value,
      hasPreview: hasAvatarPreview.value
    });
  } else {
    avatarCleanup = props.bridge.renderAvatar({
      target: avatarHost.value,
      community: snapshot.value.community,
      title: title.value,
      size: 120
    });
  }
}

function renderLinkedPeers() {
  linkedPeersCleanup?.();
  if(!linkedPeersHost.value || !snapshot.value) return;
  linkedPeersCleanup = props.bridge.renderPeerList({
    target: linkedPeersHost.value,
    props: {
      avatarSize: 'abitbigger',
      items: snapshot.value.full.linked_peers,
      middleware: props.tab.middleware,
      getPeerId: (linkedPeer: CommunityPeer) => getPeerId(linkedPeer.peer),
      getContextMenu: (linkedPeer: CommunityPeer) => permissions.value.canManageChats ? {
        buttons: [{
          icon: 'crossround',
          text: 'Community.RemoveChat',
          onClick: () => void removePeer(linkedPeer)
        }]
      } : undefined,
      onClick: (linkedPeer: CommunityPeer) => {
        void props.navigation.openLinkedChat?.({
          communityId: props.payload.communityId,
          peerId: getPeerId(linkedPeer.peer),
          linked: linkedPeer,
          joiningPeerIds
        });
      }
    }
  });
}

async function removePeer(linkedPeer: CommunityPeer) {
  const peerId = getPeerId(linkedPeer.peer);
  if(removingPeerId.value !== undefined || !props.navigation.removeLinkedChat) return;
  removingPeerId.value = peerId;
  try {
    if(await props.navigation.removeLinkedChat({communityId: props.payload.communityId, peerId})) {
      if(snapshot.value) {
        snapshot.value = {
          ...snapshot.value,
          full: {
            ...snapshot.value.full,
            linked_peers: snapshot.value.full.linked_peers.filter((item) => {
              return getPeerId(item.peer) !== peerId;
            })
          }
        };
        renderLinkedPeers();
      }
    }
  } finally {
    removingPeerId.value = undefined;
  }
}

function openAddChat() {
  void props.navigation.openAddChatToCommunity?.(props.payload.communityId);
}

function openAdministrators() {
  void props.navigation.openAdministrators?.(props.payload.communityId);
}

function openPendingRequests() {
  void props.navigation.openPendingRequests?.(props.payload.communityId);
}

function openRemovedUsers() {
  void props.navigation.openRemovedUsers?.(props.payload.communityId);
}

async function save() {
  if(!changes.value.canSave || saving.value || !controller) return;
  saving.value = true;
  try {
    const result = await controller.save({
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
  } catch{}
  finally {
    saving.value = false;
  }
}

async function deleteCommunity() {
  if(deleting.value || !controller) return;
  deleting.value = true;
  try {
    await controller.delete(props.payload.communityId);
  } catch{}
  finally {
    deleting.value = false;
  }
}

const avatarEdit = new AvatarEdit((payload) => {
  if(!permissions.value.canEditInfo) return;
  uploadAvatar.value = payload;
  hasAvatarPreview.value = true;
});

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

watch([snapshot, title, hasAvatarPreview, () => permissions.value.canEditInfo], () => {
  renderAvatar();
}, {deep: true});
watch(() => snapshot.value?.full.linked_peers, renderLinkedPeers, {deep: true});

onMounted(async() => {
  controller = createCommunityEditController({
    communityId: props.payload.communityId,
    managers: props.managers,
    notify,
    close: () => props.tab.close(),
    onError: (error) => console.error('edit community error', error)
  });
  try {
    initializeSnapshot(props.initialSnapshot || await controller.load());
    renderAvatar();
    renderLinkedPeers();
  } catch(error) {
    console.error('load community error', error);
  }
});

onBeforeUnmount(() => {
  avatarCleanup?.();
  linkedPeersCleanup?.();
  avatarEdit.clear();
  controller?.dispose();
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
