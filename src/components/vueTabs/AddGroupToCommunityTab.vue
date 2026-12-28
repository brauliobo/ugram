<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useCommunities from '@/vue/composables/useCommunities';
import CommunityAvatar from '@components/vueTabs/CommunityAvatar.vue';
import CommunityPeerRow from '@components/vueTabs/CommunityPeerRow.vue';
import {createAddGroupController, getCommunityPeerPresentation} from '@components/vueTabs/communityManagementModel';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  managers: {type: Object, required: true},
  navigation: {type: Object, required: true},
  peer: {type: Object, required: false},
  peersAdapter: {type: Object, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref({communities: [], isLoading: true, isReady: false});
const presentation = computed(() => getCommunityPeerPresentation(props.peer));
const {joinedCommunities} = useCommunities();
let controller;

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function openCommunity(community) {
  void props.navigation.openCommunityChatSettings?.({
    communityId: community.id.toChatId(),
    peerId: props.payload.peerId,
    mode: 'add',
    initialVisibility: 'visible',
    returnToEditChat: true
  });
}

function openCreate() {
  void props.navigation.openCreateCommunity?.(props.payload.peerId);
}

i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
watch(presentation, (next) => {
  props.tab.title.replaceChildren(document.createTextNode(t(next.titleKey)));
}, {immediate: true});
watch(joinedCommunities, (communities) => {
  if(communities) snapshot.value = {communities, isLoading: false, isReady: true};
});
onMounted(() => {
  controller = createAddGroupController({
    managers: props.managers.appCommunitiesManager,
    profileManager: props.managers.appProfileManager
  });
  lifecycle.onDispose(controller.subscribe((next) => snapshot.value = next));
  void controller.load().catch((error) => console.error('load joined communities error', error));
});
onBeforeUnmount(() => {
  controller?.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.community-add-group-tab(data-testid="community-add-group-tab" :data-ready="snapshot.isReady ? 'true' : 'false'")
  .community-add-group-header
    CommunityAvatar(
      :peer-id="payload.peerId"
      :title="t('Community.Title')"
      :size="90"
      :middleware="tab.middleware"
      data-testid="community-add-group-avatar"
    )
    h2 {{ t('Community.Title') }}
    p {{ t(presentation.descriptionKey) }}
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        button.row.row-clickable.hover-effect.row-with-padding.row-with-icon(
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
      .sidebar-left-section-content(data-testid="community-add-group-list")
        CommunityPeerRow(
          v-for="community in snapshot.communities"
          :key="community.id"
          :peer-id="community.id.toPeerId(true)"
          :middleware="tab.middleware"
          :peers-adapter="peersAdapter"
          :data-testid="`community-option-${String(community.id)}`"
          @activate="openCommunity(community)"
        )
        .community-empty(v-if="!snapshot.communities.length") {{ t('Community.NoCommunities') }}
</template>
