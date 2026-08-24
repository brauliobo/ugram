<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import type {AvatarEditPayload} from '@components/avatarEdit';
import AvatarEdit from '@components/avatarEdit';
import type {CommunityAddMode} from '@appManagers/utils/communities/communityAddMode';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import type {
  CommunityCreateController,
  CommunityCreateDraft,
  CommunityChatSettingsPayload,
  CommunityManagementManagers,
  CommunityManagementTabBridge,
  CommunityNavigation,
  CreateCommunityPayload
} from '@components/vueTabs/communityManagementModel';
import {createCommunityCreateController} from '@components/vueTabs/communityManagementModel';
import type {CommunityManagementBridge} from '@components/vueTabs/communityManagementBridge';

const props = defineProps<{
  tab: CommunityManagementTabBridge,
  payload: CreateCommunityPayload,
  managers: CommunityManagementManagers,
  bridge: CommunityManagementBridge,
  navigation: CommunityNavigation,
  notify?: (key: 'Community.RequestSent' | 'Community.Created' | 'Error.AnError') => void
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const title = ref('');
const mode = ref<CommunityAddMode>('all');
const sourceVisibility = ref<'visible' | 'hidden'>('visible');
const hasAvatarPreview = ref(false);
const uploadAvatar = ref<AvatarEditPayload>();
const avatarHost = ref<HTMLDivElement>();
const sourceHost = ref<HTMLDivElement>();
const modeRadioName = `community-mode-${Math.random().toString(36).slice(2)}`;
let avatarCleanup: (() => void) | undefined;
let sourceCleanup: (() => void) | undefined;
let controller: CommunityCreateController;

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function notify(key: 'Community.RequestSent' | 'Community.Created' | 'Error.AnError') {
  if(props.notify) {
    props.notify(key);
    return;
  }
  void import('@components/toast').then(({toastNew}) => toastNew({langPackKey: key}));
}

function renderAvatarEditor() {
  avatarCleanup?.();
  if(!avatarHost.value) return;
  avatarCleanup = props.bridge.renderAvatarEditor({
    target: avatarHost.value,
    avatarEdit,
    peerId: props.payload.peerId,
    title: title.value || t('Community.Title'),
    hasPreview: hasAvatarPreview.value
  });
}

function renderSourcePeer() {
  sourceCleanup?.();
  if(!sourceHost.value) return;
  sourceCleanup = props.bridge.renderPeerList({
    target: sourceHost.value,
    props: {
      items: [props.payload.peerId],
      middleware: props.tab.middleware,
      getPeerId: (peerId) => peerId,
      onClick: openVisibility
    }
  });
}

function openVisibility() {
  const options: CommunityChatSettingsPayload = {
    peerId: props.payload.peerId,
    initialVisibility: sourceVisibility.value,
    onSave: (next) => {
      sourceVisibility.value = next;
    }
  };
  void props.navigation.openCommunityChatSettings?.(options);
}

function submit() {
  if(!controller) return;
  const draft: CommunityCreateDraft = {
    title: title.value,
    visibility: sourceVisibility.value,
    mode: mode.value,
    hasAvatarPreview: hasAvatarPreview.value
  };
  void controller.submit(draft, uploadAvatar.value);
}

const avatarEdit = new AvatarEdit((payload) => {
  uploadAvatar.value = payload;
  hasAvatarPreview.value = true;
});

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

watch([title, hasAvatarPreview], renderAvatarEditor);

onMounted(() => {
  controller = createCommunityCreateController({
    peerId: props.payload.peerId,
    managers: {
      ...props.managers.appCommunitiesManager,
      appChatsManager: props.managers.appChatsManager
    },
    isAlive: () => props.tab.middleware(),
    openEditCommunity: (communityId) => props.navigation.openEditCommunity?.(communityId),
    createEditCommunityTab: props.navigation.createEditCommunityTab,
    sliceToEditChat: props.navigation.sliceToEditChat,
    notify,
    onError: (error) => console.error('create community error', error)
  });
  renderAvatarEditor();
  renderSourcePeer();
});

onBeforeUnmount(() => {
  avatarCleanup?.();
  sourceCleanup?.();
  avatarEdit.clear();
  controller?.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.community-create-tab(data-testid="community-create-tab")
  .community-create-hero(ref="avatarHost" data-testid="community-create-avatar")
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        .input-wrapper
          label.input-field-label(for="community-name") {{ t('Community.Name') }}
          input#community-name.input-field-input(
            name="community-name"
            type="text"
            maxlength="128"
            required
            v-model="title"
            data-testid="community-create-name"
          )
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-name {{ t('Community.WhoCanAddChats') }}
      .sidebar-left-section-content(role="radiogroup" :aria-label="t('Community.WhoCanAddChats')")
        label.row.row-clickable.hover-effect.row-with-padding
          input(
            type="radio"
            :name="modeRadioName"
            value="all"
            v-model="mode"
            data-testid="community-create-mode-all"
          )
          .row-title-row.row-row
            .row-title {{ t('Community.AllMembers') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.AllMembersInfo') }}
        label.row.row-clickable.hover-effect.row-with-padding
          input(
            type="radio"
            :name="modeRadioName"
            value="admins"
            v-model="mode"
            data-testid="community-create-mode-admins"
          )
          .row-title-row.row-row
            .row-title {{ t('Community.OnlyAdmins') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.OnlyAdminsInfo') }}
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-name {{ t('Community.ChatsCount', [1]) }}
      .sidebar-left-section-content
        div(ref="sourceHost" data-testid="community-create-source")
  button.btn-primary(type="button" :disabled="!title.trim() || controller?.isSubmitting()" data-testid="community-create-submit" @click="submit")
    | {{ t('Community.Create') }}
</template>
