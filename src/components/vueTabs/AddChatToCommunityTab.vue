<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsSectionHeader from '@/vue/common/DsSectionHeader.vue';
import DsStack from '@/vue/common/DsStack.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';
import CommunityPeerRow from '@components/vueTabs/CommunityPeerRow.vue';
import {createCommunityCandidatesController} from '@components/vueTabs/communityManagementModel';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  managers: {type: Object, required: true},
  navigation: {type: Object, required: true},
  peersAdapter: {type: Object, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const query = ref('');
const snapshot = ref({peerIds: [], isLoading: true, isReady: false});
let controller;

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

async function openChatSettings(peerId) {
  await props.navigation.openCommunityChatSettings?.({
    communityId: props.payload.communityId,
    peerId,
    mode: 'add',
    initialVisibility: 'visible',
    returnToEditCommunity: true
  });
  props.tab.slider.removeTabFromHistory(props.tab);
}

function createGroup() {
  void props.navigation.openNewGroup?.({
    onCreate: (chatId) => openChatSettings(chatId.toPeerId(true))
  });
}

function createChannel() {
  void props.navigation.openNewChannel?.({
    onCreate: (chatId) => openChatSettings(chatId.toPeerId(true))
  });
}

function search(value) {
  const nextValue = typeof value === 'string' ? value : (value?.target?.value ?? query.value);
  query.value = nextValue;
  controller?.search(nextValue);
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  controller = createCommunityCandidatesController({
    managers: props.managers.appCommunitiesManager
  });
  lifecycle.onDispose(controller.subscribe((next) => snapshot.value = next));
  void controller.load().catch((error) => console.error('load community candidates error', error));
});
onBeforeUnmount(() => {
  controller?.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsStack.community-add-chat-tab(
  gap="sm"
  data-testid="community-add-chat-tab"
  :data-ready="snapshot.isReady ? 'true' : 'false'"
)
  .community-add-chat-search
    StandardSearchInput(
      :model-value="query"
      input-test-id="community-add-chat-search"
      :placeholder="t('SearchPlaceholder')"
      :aria-label="t('SearchPlaceholder')"
      @update:model-value="search"
    )
  DsSection(variant="card" :padded="false" gap="xs" data-testid="community-add-chat-actions")
    DsRow(
      clickable
      icon="newgroup"
      :title="t('NewGroup')"
      test-id="community-add-chat-new-group"
      @click="createGroup"
    )
    DsRow(
      clickable
      icon="newchannel"
      :title="t('NewChannel')"
      test-id="community-add-chat-new-channel"
      @click="createChannel"
    )
  DsSection.community-add-chat-list(
    v-if="snapshot.isReady"
    variant="card"
    :padded="false"
    gap="xs"
  )
    DsSectionHeader(:title="t('FilterChats')")
    DsStack(gap="none" data-testid="community-add-chat-candidates")
      CommunityPeerRow(
        v-for="peerId in snapshot.peerIds"
        :key="peerId"
        :peer-id="peerId"
        :middleware="tab.middleware"
        :peers-adapter="peersAdapter"
        :data-testid="`community-candidate-${String(peerId)}`"
        @activate="openChatSettings(peerId)"
      )
      DsStateBlock(
        v-if="!snapshot.peerIds.length"
        kind="empty"
        compact
        :message="t('SearchEmptyViewTitle')"
      )
</template>

<style scoped>
.community-add-chat-tab {
  min-height: 100%;
}

.community-add-chat-search {
  padding: var(--ds-space-2) var(--ds-space-4);
}

.community-add-chat-list {
  display: flow-root;
  height: auto;
  min-height: 0;
}
</style>
