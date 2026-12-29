<script setup>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useCommunities from '@/vue/composables/useCommunities';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsSectionHeader from '@/vue/common/DsSectionHeader.vue';
import DsStack from '@/vue/common/DsStack.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';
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
DsStack.community-add-group-tab(
  gap="sm"
  data-testid="community-add-group-tab"
  :data-ready="snapshot.isReady ? 'true' : 'false'"
)
  DsStack.community-add-group-header(gap="xs" align="center")
    CommunityAvatar(
      :peer-id="payload.peerId"
      :title="t('Community.Title')"
      :size="90"
      :middleware="tab.middleware"
      data-testid="community-add-group-avatar"
    )
    h2.community-add-group-title {{ t('Community.Title') }}
    p.community-add-group-description {{ t(presentation.descriptionKey) }}
  DsSection(variant="card" :padded="false" gap="xs")
    DsRow(
      clickable
      icon="newgroup"
      :title="t('Community.Create')"
      test-id="community-add-group-create"
      @click="openCreate"
    )
  DsSection(v-if="snapshot.isReady" variant="card" :padded="false" gap="xs")
    DsSectionHeader(:title="t('Community.AddExisting')")
    DsStack(gap="none" data-testid="community-add-group-list")
      CommunityPeerRow(
        v-for="community in snapshot.communities"
        :key="community.id"
        :peer-id="community.id.toPeerId(true)"
        :middleware="tab.middleware"
        :peers-adapter="peersAdapter"
        :data-testid="`community-option-${String(community.id)}`"
        @activate="openCommunity(community)"
      )
      DsStateBlock(
        v-if="!snapshot.communities.length"
        kind="empty"
        compact
        :message="t('Community.NoCommunities')"
      )
</template>

<style scoped>
.community-add-group-header {
  padding: var(--ds-space-4) var(--ds-space-5) var(--ds-space-2);
  text-align: center;
}

.community-add-group-title {
  margin: var(--ds-space-1) 0 0;
  color: var(--primary-text-color);
  font-size: var(--ds-text-2xl);
  font-weight: var(--ds-weight-semibold);
}

.community-add-group-description {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-normal);
}
</style>
