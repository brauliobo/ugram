<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import AvatarEdit from '@components/avatarEdit';
import {COMMUNITY_DESCRIPTION_MAX_LENGTH, COMMUNITY_TITLE_MAX_LENGTH} from '@components/communities/communityEditState';
import CommunityAvatar from '@components/vueTabs/CommunityAvatar.vue';
import CommunityAvatarEditor from '@components/vueTabs/CommunityAvatarEditor.vue';
import CommunityPeerRow from '@components/vueTabs/CommunityPeerRow.vue';
import {createCommunityEditController, getCommunityEditChanges, getCommunityEditInitialState, getCommunityEditPermissions} from '@components/vueTabs/communityManagementModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useCommunities from '@/vue/composables/useCommunities';
import Button from '@/vue/common/buttons/Button.vue';
import Fab from '@/vue/common/buttons/Fab.vue';
import Row from '@/vue/common/layout/Row.vue';
import Section from '@/vue/common/layout/Section.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import Radio from '@/vue/common/inputs/Radio.vue';
import Textarea from '@/vue/common/inputs/Textarea.vue';
import backend from '@backend';

const props = defineProps({
  tab: {type: Object, required: true}, payload: {type: Object, required: true},
  navigation: {type: Object, required: true}, initialSnapshot: {type: Object, required: false}, notify: {type: Function, required: false},
  peersAdapter: {type: Object, required: false}, avatarEditorFactory: {type: Function, required: false}, confirmDelete: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const source = useCommunities({communityId: () => props.payload.communityId});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef();
const title = ref('');
const savedTitle = ref('');
const about = ref('');
const savedAbout = ref('');
const mode = ref('all');
const savedMode = ref('all');
const hasAvatarPreview = ref(false);
const saving = ref(false);
const deleting = ref(false);
const removingPeerId = ref();
const modeRadioName = `community-edit-mode-${Math.random().toString(36).slice(2)}`;
const joiningPeerIds = new Set();
let uploadAvatar;
let controller;

const permissions = computed(() => snapshot.value ? getCommunityEditPermissions(snapshot.value.community) : {canEditInfo: false, canManageChats: false, canDeleteCommunity: false});
const changes = computed(() => getCommunityEditChanges({title: title.value, savedTitle: savedTitle.value, about: about.value, savedAbout: savedAbout.value, mode: mode.value, savedMode: savedMode.value, hasAvatarPreview: hasAvatarPreview.value, permissions: permissions.value, saving: saving.value}));
const communityPeerId = computed(() => snapshot.value?.community.id.toPeerId(true));
const linkedPeers = computed(() => backend.model.peer.communityLinkedPeers(snapshot.value?.full));
const pendingRequestsCount = computed(() => backend.model.peer.pendingLinkRequestsCount(snapshot.value?.full));
const aboutInvalid = computed(() => [...about.value].length > COMMUNITY_DESCRIPTION_MAX_LENGTH);

function t(key, args) { languageVersion.value; return i18n.t(key, args); }
function notify(key) {
  if(props.notify) return props.notify(key);
  void import('@components/toast').then(({toastNew}) => toastNew({langPackKey: key}));
}
function initialize(next) {
  snapshot.value = next;
  const state = getCommunityEditInitialState(next.community, next.full);
  title.value = savedTitle.value = state.title;
  about.value = savedAbout.value = state.about;
  mode.value = savedMode.value = state.mode;
}
async function save() {
  if(!changes.value.canSave || saving.value || !controller) return;
  saving.value = true;
  try {
    const result = await controller.save({communityId: props.payload.communityId, title: title.value, savedTitle: savedTitle.value, about: about.value, savedAbout: savedAbout.value, mode: mode.value, savedMode: savedMode.value, hasAvatarPreview: hasAvatarPreview.value, permissions: permissions.value, uploadAvatar});
    savedTitle.value = result.savedTitle;
    savedAbout.value = result.savedAbout;
    savedMode.value = result.savedMode;
    if(result.avatarSaved) { hasAvatarPreview.value = false; uploadAvatar = undefined; }
    if(!changes.value.dirty) props.tab.close();
  } catch{}
  finally { saving.value = false; }
}
async function removePeer(linkedPeer) {
  const peerId = backend.model.peer.peerId(linkedPeer.peer);
  if(removingPeerId.value !== undefined || !props.navigation.removeLinkedChat) return;
  removingPeerId.value = peerId;
  try {
    if(await props.navigation.removeLinkedChat({communityId: props.payload.communityId, peerId}) && snapshot.value) {
      snapshot.value = {...snapshot.value, full: {...snapshot.value.full, linked_peers: linkedPeers.value.filter((item) => backend.model.peer.peerId(item.peer) !== peerId)}};
    }
  } finally { removingPeerId.value = undefined; }
}
function openLinkedPeer(linkedPeer) {
  void props.navigation.openLinkedChat?.({communityId: props.payload.communityId, peerId: backend.model.peer.peerId(linkedPeer.peer), linked: linkedPeer, joiningPeerIds});
}
async function confirmDelete() {
  if(props.confirmDelete) return props.confirmDelete();
  try {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    await confirmationPopup({titleLangKey: 'Community.Delete', descriptionLangKey: 'Community.DeleteConfirm', button: {langKey: 'Delete', isDanger: true}});
    return true;
  } catch{ return false; }
}
async function deleteCommunity() {
  if(deleting.value || !controller || !await confirmDelete()) return;
  deleting.value = true;
  try { await controller.delete(props.payload.communityId); }
  catch{}
  finally { deleting.value = false; }
}
const createAvatarEditor = props.avatarEditorFactory || ((onChange) => new AvatarEdit(onChange));
const avatarEdit = createAvatarEditor((payload) => {
  if(!permissions.value.canEditInfo) return;
  uploadAvatar = payload;
  hasAvatarPreview.value = true;
});

i18n.subscribe(() => languageVersion.value++, lifecycle);
watch([source.revision, source.community, source.full], ([, community, full]) => {
  if(!community || !full) return;
  const next = {
    community: {...community},
    full: {...full, linked_peers: full.linked_peers.map((item) => ({...item}))}
  };
  if(!snapshot.value) initialize(next);
  else snapshot.value = next;
}, {flush: 'post'});
onMounted(async() => {
  controller = createCommunityEditController({communityId: props.payload.communityId, notify, close: () => props.tab.close(), onError: (error) => console.error('edit community error', error)});
  try { initialize(props.initialSnapshot || await controller.load()); }
  catch(error) { console.error('load community error', error); }
});
onBeforeUnmount(() => { avatarEdit.clear(); uploadAvatar = undefined; controller?.dispose(); lifecycle.dispose(); });
</script>

<template lang="pug">
Stack.community-edit-tab(
  gap="sm"
  data-testid="community-edit-tab"
  :data-ready="snapshot ? 'true' : 'false'"
  :aria-busy="saving || deleting"
)
  Teleport(:to="tab.content")
    Fab(
      v-if="changes.dirty"
      icon="check"
      :visible="changes.dirty"
      :disabled="!changes.canSave"
      :busy="saving"
      :aria-label="t('Save')"
      test-id="community-edit-save"
      @click="save"
    )
  template(v-if="snapshot")
    .community-edit-hero(data-testid="community-edit-avatar")
      CommunityAvatarEditor(
        v-if="permissions.canEditInfo"
        :editor="avatarEdit"
        :has-preview="hasAvatarPreview"
        :middleware="tab.middleware"
        :peer-id="communityPeerId"
        :title="title"
        :upload-label="t('ChatAutomation.EditPhoto')"
      )
      CommunityAvatar(
        v-else
        :community="snapshot.community"
        :middleware="tab.middleware"
        :title="title"
        :size="120"
      )
    Section(variant="card" gap="md")
      TextField(
        v-model="title"
        input-id="community-edit-name"
        name="community-name"
        :label="t('Community.Name')"
        :maxlength="COMMUNITY_TITLE_MAX_LENGTH"
        required
        :disabled="!permissions.canEditInfo"
        input-test-id="community-edit-name"
      )
      Textarea(
        input-id="community-edit-description"
        name="community-description"
        :label="t('DescriptionOptionalPlaceholder')"
        :maxlength="COMMUNITY_DESCRIPTION_MAX_LENGTH"
        :disabled="!permissions.canEditInfo"
        :aria-invalid="aboutInvalid"
        input-test-id="community-edit-description"
        v-model="about"
      )
    Section(v-if="permissions.canManageChats" variant="card" :padded="false" gap="xs")
      SectionHeader(:title="t('Community.WhoCanAddChats')")
      Stack.community-edit-options(gap="sm" role="radiogroup" :aria-label="t('Community.WhoCanAddChats')")
        Radio(
          v-model="mode"
          :name="modeRadioName"
          value="all"
          :label="t('Community.AllMembers')"
          input-test-id="community-edit-mode-all"
        )
        Radio(
          v-model="mode"
          :name="modeRadioName"
          value="admins"
          :label="t('Community.OnlyAdmins')"
          input-test-id="community-edit-mode-admins"
        )
    Section(variant="card" :padded="false" gap="none")
      Row(
        clickable
        icon="admin"
        :title="t('PeerInfo.Administrators')"
        :value="backend.model.peer.adminsCount(snapshot.full) || 0"
        test-id="community-edit-administrators"
        @click="navigation.openAdministrators?.(payload.communityId)"
      )
      Row(
        v-if="permissions.canManageChats && pendingRequestsCount"
        clickable
        icon="adduser"
        :title="t('Community.PendingRequests')"
        :value="pendingRequestsCount"
        test-id="community-edit-pending"
        @click="navigation.openPendingRequests?.(payload.communityId)"
      )
      Row(
        clickable
        icon="deleteuser"
        :title="t('ChannelBlockedUsers')"
        :value="backend.model.peer.removedCount(snapshot.full) || 0"
        test-id="community-edit-removed"
        @click="navigation.openRemovedUsers?.(payload.communityId)"
      )
    Section(variant="card" :padded="false" gap="xs")
      SectionHeader(:title="t('Community.ChatsCount', [linkedPeers.length])")
      Row(
        v-if="permissions.canManageChats"
        clickable
        icon="add"
        :title="t('Community.AddChat')"
        test-id="community-edit-add-chat"
        @click="navigation.openAddChatToCommunity?.(payload.communityId)"
      )
      CommunityPeerRow(
        v-for="linkedPeer in linkedPeers"
        :key="backend.model.peer.peerId(linkedPeer.peer)"
        :peer-id="backend.model.peer.peerId(linkedPeer.peer)"
        :middleware="tab.middleware"
        :peers-adapter="peersAdapter"
        :removable="permissions.canManageChats"
        :disabled="removingPeerId === backend.model.peer.peerId(linkedPeer.peer)"
        :subtitle="t(linkedPeer.visible === false ? 'Community.Hidden' : 'Community.Visible')"
        :data-visibility="linkedPeer.visible === false ? 'hidden' : 'visible'"
        data-testid="community-edit-linked-peer"
        @activate="openLinkedPeer(linkedPeer)"
        @remove="removePeer(linkedPeer)"
      )
    Section(variant="card" gap="xs")
      Button(
        variant="ghost"
        size="md"
        full-width
        :disabled="saving || deleting"
        test-id="community-edit-cancel"
        @click="tab.close()"
      ) {{ t('Cancel') }}
      Button(
        v-if="permissions.canDeleteCommunity"
        variant="danger"
        size="md"
        full-width
        :disabled="deleting"
        test-id="community-edit-delete"
        @click="deleteCommunity"
      ) {{ t('Community.Delete') }}
  StateBlock(v-else kind="loading" :message="t('Loading')")
</template>

<style scoped>
.community-edit-hero {
  display: flex;
  justify-content: center;
  padding-block: var(--ds-space-4) var(--ds-space-2);
}

.community-edit-options {
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-3);
}
</style>
