<script setup vapor>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';
import CommunityPeerRow from '@components/vueTabs/CommunityPeerRow.vue';
import {createCommunityCandidatesController} from '@components/vueTabs/communityManagementModel';
import styles from '@components/communities/addChatToCommunity.module.scss';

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
div.community-add-chat-tab(:class="styles.root" data-testid="community-add-chat-tab" :data-ready="snapshot.isReady ? 'true' : 'false'")
  .input-wrapper(:class="styles.search")
    StandardSearchInput(
      :model-value="query"
      input-test-id="community-add-chat-search"
      :placeholder="t('SearchPlaceholder')"
      :aria-label="t('SearchPlaceholder')"
      @update:model-value="search"
    )
  section.sidebar-left-section-container(data-testid="community-add-chat-actions")
    .sidebar-left-section
      .sidebar-left-section-content
        button.row.row-clickable.hover-effect.row-with-padding.row-with-icon(
          type="button"
          data-testid="community-add-chat-new-group"
          @click="createGroup"
        )
          span.row-icon.tgico.tgico-newgroup(aria-hidden="true")
          .row-title-row.row-row
            .row-title {{ t('NewGroup') }}
        button.row.row-clickable.hover-effect.row-with-padding.row-with-icon(
          type="button"
          data-testid="community-add-chat-new-channel"
          @click="createChannel"
        )
          span.row-icon.tgico.tgico-newchannel(aria-hidden="true")
          .row-title-row.row-row
            .row-title {{ t('NewChannel') }}
  section.sidebar-left-section-container(v-if="snapshot.isReady" :class="styles.listSection")
    .sidebar-left-section
      .sidebar-left-section-name {{ t('FilterChats') }}
      .sidebar-left-section-content(data-testid="community-add-chat-candidates")
        CommunityPeerRow(
          v-for="peerId in snapshot.peerIds"
          :key="peerId"
          :peer-id="peerId"
          :middleware="tab.middleware"
          :peers-adapter="peersAdapter"
          :data-testid="`community-candidate-${String(peerId)}`"
          @activate="openChatSettings(peerId)"
        )
        .community-empty(v-if="!snapshot.peerIds.length") {{ t('SearchEmptyViewTitle') }}
</template>
