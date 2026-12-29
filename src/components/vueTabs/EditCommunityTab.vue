<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import AvatarEdit from '@components/avatarEdit';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {COMMUNITY_DESCRIPTION_MAX_LENGTH, COMMUNITY_TITLE_MAX_LENGTH} from '@components/communities/communityEditState';
import CommunityAvatar from '@components/vueTabs/CommunityAvatar.vue';
import CommunityAvatarEditor from '@components/vueTabs/CommunityAvatarEditor.vue';
import CommunityPeerRow from '@components/vueTabs/CommunityPeerRow.vue';
import {createCommunityEditController, getCommunityEditChanges, getCommunityEditInitialState, getCommunityEditPermissions} from '@components/vueTabs/communityManagementModel';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useCommunities from '@/vue/composables/useCommunities';
import StandardTextarea from '@/vue/common/StandardTextarea.vue';

const props = defineProps({
  tab: {type: Object, required: true}, payload: {type: Object, required: true}, managers: {type: Object, required: true},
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
const linkedPeers = computed(() => snapshot.value?.full.linked_peers || []);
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
  const peerId = getPeerId(linkedPeer.peer);
  if(removingPeerId.value !== undefined || !props.navigation.removeLinkedChat) return;
  removingPeerId.value = peerId;
  try {
    if(await props.navigation.removeLinkedChat({communityId: props.payload.communityId, peerId}) && snapshot.value) {
      snapshot.value = {...snapshot.value, full: {...snapshot.value.full, linked_peers: linkedPeers.value.filter((item) => getPeerId(item.peer) !== peerId)}};
    }
  } finally { removingPeerId.value = undefined; }
}
function openLinkedPeer(linkedPeer) {
  void props.navigation.openLinkedChat?.({communityId: props.payload.communityId, peerId: getPeerId(linkedPeer.peer), linked: linkedPeer, joiningPeerIds});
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
watch([source.community, source.full], ([community, full]) => {
  if(!community || !full) return;
  if(!snapshot.value) initialize({community, full});
  else snapshot.value = {community, full};
}, {flush: 'post'});
onMounted(async() => {
  controller = createCommunityEditController({communityId: props.payload.communityId, managers: props.managers, notify, close: () => props.tab.close(), onError: (error) => console.error('edit community error', error)});
  try { initialize(props.initialSnapshot || await controller.load()); }
  catch(error) { console.error('load community error', error); }
});
onBeforeUnmount(() => { avatarEdit.clear(); uploadAvatar = undefined; controller?.dispose(); lifecycle.dispose(); });
</script>

<template lang="pug">
div.community-edit-tab(data-testid="community-edit-tab" :data-ready="snapshot ? 'true' : 'false'" :aria-busy="saving || deleting")
  Teleport(:to="tab.content")
    button.btn-icon.blue.primary.appear-zoom(v-if="changes.dirty" :class="{'appear-zoom--active': changes.dirty}" type="button" :disabled="!changes.canSave" data-testid="community-edit-save" :aria-label="t('Save')" @click="save")
      span.tgico.tgico-check
  template(v-if="snapshot")
    .community-edit-hero(data-testid="community-edit-avatar")
      CommunityAvatarEditor(v-if="permissions.canEditInfo" :editor="avatarEdit" :has-preview="hasAvatarPreview" :middleware="tab.middleware" :peer-id="communityPeerId" :title="title" :upload-label="t('ChatAutomation.EditPhoto')")
      CommunityAvatar(v-else :community="snapshot.community" :middleware="tab.middleware" :title="title" :size="120")
    section.sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          .input-wrapper
            label.input-field-label(for="community-edit-name") {{ t('Community.Name') }}
            input#community-edit-name.input-field-input(name="community-name" type="text" :maxlength="COMMUNITY_TITLE_MAX_LENGTH" required :disabled="!permissions.canEditInfo" v-model="title" data-testid="community-edit-name")
          .input-wrapper
            StandardTextarea(
              input-id="community-edit-description"
              name="community-description"
              :label="t('DescriptionOptionalPlaceholder')"
              :maxlength="COMMUNITY_DESCRIPTION_MAX_LENGTH"
              :disabled="!permissions.canEditInfo"
              :aria-invalid="aboutInvalid"
              input-test-id="community-edit-description"
              v-model="about"
            )
    section.sidebar-left-section-container(v-if="permissions.canManageChats")
      .sidebar-left-section
        .sidebar-left-section-name {{ t('Community.WhoCanAddChats') }}
        .sidebar-left-section-content(role="radiogroup" :aria-label="t('Community.WhoCanAddChats')")
          label.row.row-clickable.hover-effect.row-with-padding
            .row-title-row.row-row
              .row-title
                .radio-field
                  input(type="radio" :name="modeRadioName" value="all" v-model="mode" data-testid="community-edit-mode-all")
                  .radio-field-main {{ t('Community.AllMembers') }}
          label.row.row-clickable.hover-effect.row-with-padding
            .row-title-row.row-row
              .row-title
                .radio-field
                  input(type="radio" :name="modeRadioName" value="admins" v-model="mode" data-testid="community-edit-mode-admins")
                  .radio-field-main {{ t('Community.OnlyAdmins') }}
    section.sidebar-left-section-container
      .sidebar-left-section
        button.row.row-clickable.hover-effect.row-with-padding.row-with-icon(type="button" data-testid="community-edit-administrators" @click="navigation.openAdministrators?.(payload.communityId)")
          span.row-icon.tgico.tgico-admin(aria-hidden="true")
          .row-title-row.row-row
            .row-title {{ t('PeerInfo.Administrators') }}
            .row-title-right {{ snapshot.full.admins_count || 0 }}
        button.row.row-clickable.hover-effect.row-with-padding.row-with-icon(v-if="permissions.canManageChats && snapshot.full.peer_link_requests_pending" type="button" data-testid="community-edit-pending" @click="navigation.openPendingRequests?.(payload.communityId)")
          span.row-icon.tgico.tgico-adduser(aria-hidden="true")
          .row-title-row.row-row
            .row-title {{ t('Community.PendingRequests') }}
            .row-title-right {{ snapshot.full.peer_link_requests_pending }}
        button.row.row-clickable.hover-effect.row-with-padding.row-with-icon(type="button" data-testid="community-edit-removed" @click="navigation.openRemovedUsers?.(payload.communityId)")
          span.row-icon.tgico.tgico-deleteuser(aria-hidden="true")
          .row-title-row.row-row
            .row-title {{ t('ChannelBlockedUsers') }}
            .row-title-right {{ snapshot.full.kicked_count || 0 }}
    section.sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-name {{ t('Community.ChatsCount', [linkedPeers.length]) }}
        .sidebar-left-section-content
          button.row.row-clickable.hover-effect.row-with-padding.row-with-icon(v-if="permissions.canManageChats" type="button" data-testid="community-edit-add-chat" @click="navigation.openAddChatToCommunity?.(payload.communityId)")
            span.row-icon.tgico.tgico-add(aria-hidden="true")
            .row-title-row.row-row
              .row-title {{ t('Community.AddChat') }}
          CommunityPeerRow(v-for="linkedPeer in linkedPeers" :key="getPeerId(linkedPeer.peer)" :peer-id="getPeerId(linkedPeer.peer)" :middleware="tab.middleware" :peers-adapter="peersAdapter" :removable="permissions.canManageChats" :disabled="removingPeerId === getPeerId(linkedPeer.peer)" :subtitle="t(linkedPeer.visible === false ? 'Community.Hidden' : 'Community.Visible')" :data-visibility="linkedPeer.visible === false ? 'hidden' : 'visible'" data-testid="community-edit-linked-peer" @activate="openLinkedPeer(linkedPeer)" @remove="removePeer(linkedPeer)")
    section.sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          button.btn-primary.btn-transparent(type="button" :disabled="saving || deleting" data-testid="community-edit-cancel" @click="tab.close()") {{ t('Cancel') }}
          button.btn-primary.btn-transparent.danger(v-if="permissions.canDeleteCommunity" type="button" :disabled="deleting" data-testid="community-edit-delete" @click="deleteCommunity") {{ t('Community.Delete') }}
</template>
