<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import type {Chat, User} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import type {
  CommunityChatSettingsPayload,
  CommunityManagementManagers,
  CommunityManagementTabBridge,
  CommunityNavigation
} from '@components/vueTabs/communityManagementModel';
import {
  getCommunityPeerPresentation,
  saveCommunityChatSettings
} from '@components/vueTabs/communityManagementModel';
import type {CommunityManagementBridge} from '@components/vueTabs/communityManagementBridge';

const props = defineProps<{
  tab: CommunityManagementTabBridge,
  payload: CommunityChatSettingsPayload,
  managers: CommunityManagementManagers,
  bridge: CommunityManagementBridge,
  navigation: CommunityNavigation,
  peer?: Chat | User,
  confirmSuggestion?: (suggestionKey: 'Community.AddBotConfirm' | 'Community.AddChannelConfirm' | 'Community.AddGroupConfirm') => Promise<boolean>,
  showPeersLimit?: (limit: number, isBot: boolean) => void,
  notify?: (key: 'Community.RequestSent' | 'Community.BotAdded' | 'Community.ChannelAdded' | 'Community.GroupAdded' | 'Error.AnError') => void
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const visibility = ref<'visible' | 'hidden'>(props.payload.initialVisibility || 'visible');
const saving = ref(false);
const peerHost = ref<HTMLDivElement>();
let peerCleanup: (() => void) | undefined;

const presentation = computed(() => getCommunityPeerPresentation(props.peer));
const mode = computed(() => props.payload.mode || 'settings');

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function notify(key: 'Community.RequestSent' | 'Community.BotAdded' | 'Community.ChannelAdded' | 'Community.GroupAdded' | 'Error.AnError') {
  if(props.notify) {
    props.notify(key);
    return;
  }
  void import('@components/toast').then(({toastNew}) => toastNew({langPackKey: key}));
}

async function confirmSuggestion(suggestionKey: 'Community.AddBotConfirm' | 'Community.AddChannelConfirm' | 'Community.AddGroupConfirm') {
  if(props.confirmSuggestion) return props.confirmSuggestion(suggestionKey);
  try {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    await confirmationPopup({
      titleLangKey: 'Community.AddTo',
      descriptionLangKey: suggestionKey,
      button: {langKey: 'Add'}
    });
    return true;
  } catch{
    return false;
  }
}

function showPeersLimit(limit: number, isBot: boolean) {
  if(props.showPeersLimit) {
    props.showPeersLimit(limit, isBot);
    return;
  }
  void import('@components/toast').then(({toastNew}) => toastNew({
    langPackKey: isBot ? 'Community.BotPeersLimit' : 'Community.PeersLimit',
    langPackArguments: [limit]
  }));
}

function renderPeer() {
  peerCleanup?.();
  if(!peerHost.value) return;
  peerCleanup = props.bridge.renderPeerList({
    target: peerHost.value,
    props: {
      items: [props.payload.peerId],
      middleware: props.tab.middleware,
      getPeerId: (peerId) => peerId
    }
  });
}

async function save() {
  if(saving.value) return;
  saving.value = true;
  try {
    await saveCommunityChatSettings({
      communityId: props.payload.communityId,
      peerId: props.payload.peerId,
      mode: mode.value,
      visibility: visibility.value,
      onSave: props.payload.onSave,
      canManageLinkedPeers: (communityId) => props.managers.appCommunitiesManager.canManageLinkedPeers(communityId),
      togglePeerLink: (options) => props.managers.appCommunitiesManager.togglePeerLink(options),
      getPeersLimit: (isBot) => props.managers.appCommunitiesManager.getPeersLimit(isBot),
      confirmSuggestion,
      suggestionKey: presentation.value.suggestionKey,
      showPeersLimit,
      returnToEditChat: props.payload.returnToEditChat,
      returnToEditCommunity: props.payload.returnToEditCommunity,
      closeTo: props.navigation.closeTo,
      close: () => props.tab.close(),
      notify,
      addedKey: presentation.value.addedKey
    });
  } catch(error) {
    console.error('save community chat settings error', error);
  } finally {
    saving.value = false;
  }
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(renderPeer);
onBeforeUnmount(() => {
  peerCleanup?.();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.community-chat-settings-tab(data-testid="community-chat-settings-tab")
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        div(ref="peerHost" data-testid="community-chat-settings-peer")
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-name {{ t('Community.ChatVisibility') }}
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.VisibilityImmutable') }}
      .sidebar-left-section-content(role="radiogroup" :aria-label="t('Community.ChatVisibility')")
        label.row.row-clickable.hover-effect.row-with-padding
          input(
            type="radio"
            name="community-chat-visibility"
            value="visible"
            v-model="visibility"
            data-testid="community-chat-settings-visible"
            @change="visibility = 'visible'"
          )
          .row-title-row.row-row
            .row-title {{ t('Community.Visible') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.VisibleInfo') }}
        label.row.row-clickable.hover-effect.row-with-padding
          input(
            type="radio"
            name="community-chat-visibility"
            value="hidden"
            v-model="visibility"
            data-testid="community-chat-settings-hidden"
            @change="visibility = 'hidden'"
          )
          .row-title-row.row-row
            .row-title {{ t('Community.Hidden') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.HiddenInfo') }}
  button.btn-primary(type="button" :disabled="saving" data-testid="community-chat-settings-save" @click="save")
    | {{ t(mode === 'add' ? 'Community.AddTo' : 'Community.SaveChanges') }}
</template>
