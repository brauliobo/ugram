<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import type {SliderSuperTab} from '@components/slider';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import type {
  AddChatToCommunityPayload,
  CommunityManagementManagers,
  CommunityManagementTabBridge,
  CommunityNavigation,
  CommunityCandidatesController
} from '@components/vueTabs/communityManagementModel';
import {createCommunityCandidatesController} from '@components/vueTabs/communityManagementModel';
import type {CommunityManagementBridge} from '@components/vueTabs/communityManagementBridge';
import styles from '@components/communities/addChatToCommunity.module.scss';

const props = defineProps<{
  tab: CommunityManagementTabBridge,
  payload: AddChatToCommunityPayload,
  managers: CommunityManagementManagers,
  bridge: CommunityManagementBridge,
  navigation: CommunityNavigation
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const actionsHost = ref<HTMLDivElement>();
let selector: ReturnType<CommunityManagementBridge['createPeerSelector']>;
let controller: CommunityCandidatesController;

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

async function openChatSettings(peerId: PeerId) {
  await props.navigation.openCommunityChatSettings?.({
    communityId: props.payload.communityId,
    peerId,
    mode: 'add',
    initialVisibility: 'visible',
    returnToEditCommunity: true
  });
  props.tab.slider.removeTabFromHistory(props.tab as unknown as SliderSuperTab);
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

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(() => {
  controller = createCommunityCandidatesController({
    managers: props.managers.appCommunitiesManager
  });
  selector = props.bridge.createPeerSelector({
    appendTo: props.tab.content,
    managers: props.tab.managers,
    middleware: props.tab.middleware,
    peerType: ['custom'],
    multiSelect: false,
    meAsSaved: false,
    placeholder: 'SearchPlaceholder',
    sectionNameLangPackKey: 'FilterChats',
    getMoreCustom: async(query, middleware) => {
      await controller.load();
      if(!middleware()) return;
      return {
        result: controller.getPeerIds(query),
        isEnd: true
      };
    },
    onSelect: (peerId) => {
      void openChatSettings(peerId);
      return false;
    }
  });
  selector.section.container.classList.add(styles.listSection);
  if(actionsHost.value) selector.scrollable.prepend(actionsHost.value);
  selector.checkForTriggers();
  void controller.load().catch((error) => console.error('load community candidates error', error));
});

onBeforeUnmount(() => {
  selector?.container.remove();
  controller?.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.community-add-chat-tab(data-testid="community-add-chat-tab" :data-ready="!!selector ? 'true' : 'false'")
  section(ref="actionsHost" data-testid="community-add-chat-actions")
    button.row.row-clickable.hover-effect.row-with-padding(
      type="button"
      data-testid="community-add-chat-new-group"
      @click="createGroup"
    )
      span.row-icon.tgico.tgico-newgroup(aria-hidden="true")
      .row-title-row.row-row
        .row-title {{ t('NewGroup') }}
    button.row.row-clickable.hover-effect.row-with-padding(
      type="button"
      data-testid="community-add-chat-new-channel"
      @click="createChannel"
    )
      span.row-icon.tgico.tgico-newchannel(aria-hidden="true")
      .row-title-row.row-row
        .row-title {{ t('NewChannel') }}
</template>
