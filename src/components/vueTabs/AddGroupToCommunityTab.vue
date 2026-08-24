<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import type {Chat, User} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import type {
  AddGroupController,
  AddGroupSnapshot,
  AddGroupToCommunityPayload,
  CommunityManagementManagers,
  CommunityManagementTabBridge,
  CommunityNavigation
} from '@components/vueTabs/communityManagementModel';
import {createAddGroupController, getCommunityPeerPresentation} from '@components/vueTabs/communityManagementModel';
import type {CommunityManagementBridge} from '@components/vueTabs/communityManagementBridge';

const props = defineProps<{
  tab: CommunityManagementTabBridge,
  payload: AddGroupToCommunityPayload,
  managers: CommunityManagementManagers,
  bridge: CommunityManagementBridge,
  navigation: CommunityNavigation,
  peer?: Chat | User
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const avatarHost = ref<HTMLDivElement>();
const communitiesHost = ref<HTMLDivElement>();
const snapshot = ref<AddGroupSnapshot>({
  communities: [],
  isLoading: true,
  isReady: false
});
const presentation = computed(() => getCommunityPeerPresentation(props.peer));
let avatarCleanup: (() => void) | undefined;
let communitiesCleanup: (() => void) | undefined;
let controller: AddGroupController;

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function renderAvatar() {
  avatarCleanup?.();
  if(!avatarHost.value) return;
  avatarCleanup = props.bridge.renderAvatar({
    target: avatarHost.value,
    peerId: props.payload.peerId,
    title: t('Community.Title'),
    size: 90
  });
}

function renderCommunities() {
  communitiesCleanup?.();
  if(!communitiesHost.value || !snapshot.value.isReady) return;
  communitiesCleanup = props.bridge.renderCommunityList({
    target: communitiesHost.value,
    communities: snapshot.value.communities,
    middleware: props.tab.middleware,
    onClick: (community) => {
      void props.navigation.openCommunityChatSettings?.({
        communityId: community.id.toChatId(),
        peerId: props.payload.peerId,
        mode: 'add',
        initialVisibility: 'visible',
        returnToEditChat: true
      });
    }
  });
}

function openCreate() {
  void props.navigation.openCreateCommunity?.(props.payload.peerId);
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

watch(presentation, (next) => {
  props.tab.title.replaceChildren(document.createTextNode(t(next.titleKey)));
  renderAvatar();
}, {immediate: true});
watch(
  [communitiesHost, () => snapshot.value.isReady, () => snapshot.value.communities],
  renderCommunities,
  {deep: true, flush: 'post'}
);

onMounted(() => {
  controller = createAddGroupController({
    managers: props.managers.appCommunitiesManager,
    profileManager: props.managers.appProfileManager
  });
  lifecycle.onDispose(controller.subscribe((next) => {
    snapshot.value = next;
  }));
  void controller.load().catch((error) => console.error('load joined communities error', error));
  renderAvatar();
});

onBeforeUnmount(() => {
  avatarCleanup?.();
  communitiesCleanup?.();
  controller?.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.community-add-group-tab(data-testid="community-add-group-tab" :data-ready="snapshot.isReady ? 'true' : 'false'")
  .community-add-group-header
    div(ref="avatarHost" data-testid="community-add-group-avatar")
    h2 {{ t('Community.Title') }}
    p {{ t(presentation.descriptionKey) }}
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        button.row.row-clickable.hover-effect.row-with-padding(
          type="button"
          data-testid="community-add-group-create"
          @click="openCreate"
        )
          span.row-icon.tgico.tgico-newgroup(aria-hidden="true")
          .row-title-row.row-row
            .row-title {{ t('Community.Create') }}
  section.sidebar-left-section-container(v-if="snapshot.isReady")
    .sidebar-left-section
      .sidebar-left-section-name {{ t('Community.AddExisting') }}
      .sidebar-left-section-content
        div(ref="communitiesHost" data-testid="community-add-group-list")
        .community-empty(v-if="!snapshot.communities.length") {{ t('Community.NoCommunities') }}
</template>
