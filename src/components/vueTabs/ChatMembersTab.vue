<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import rootScope from '@lib/rootScope';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {handleChannelsTooMuch} from '@components/popups/channelsTooMuch';
import addChatUsers from '@components/addChatUsers';
import PeerSelector from '@components/vueTabs/PeerSelector.vue';
import {
  createChatMembersController,
  formatChatMemberSubtitle,
  getChatMemberActions,
  getChatMemberRoleBadge
} from '@components/vueTabs/chatMembersModel';
import {openUserPermissionsTab} from '@components/vueTabs/userPermissionsNavigation';
import {openPeerProfile} from '@components/chat/userProfileRouting';
import {appImManager} from '@lib/appImManagerInstance';
import Fab from '@/vue/common/buttons/Fab.vue';
import Icon from '@/vue/common/display/Icon.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';

const props = defineProps({
  chatId: {type: [String, Number], required: true},
  getAppConfig: {type: Function, required: false},
  handleChannelsTooMuch: {type: Function, required: false},
  managers: {type: Object, required: false},
  navigation: {type: Object, required: false},
  openAddMembers: {type: Function, required: false},
  selectorControllerFactory: {type: Function, required: false},
  selectorManagers: {type: Object, required: false},
  tab: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const LOADING_DELAY_MS = 180;
const selector = ref();
const isReady = ref(false);
const isLoading = ref(false);
const showLoading = ref(false);
const loadError = ref(false);
let loadingTimer;
const canAddMembers = ref(false);
const canHideMembers = ref(false);
const canChangePermissions = ref(false);
const canManageAdmins = ref(false);
const participantsHidden = ref(false);
const initialParticipantsHidden = ref(false);
const isTogglingHidden = ref(false);
const isBroadcast = ref(false);
const isChannel = ref(false);
const languageVersion = ref(0);
const titleKey = ref();
const managers = props.managers || props.tab.managers;
const selectorManagers = props.selectorManagers || props.tab.managers;
const controller = createChatMembersController({
  chatId: props.chatId,
  managers: {
    appChatsManager: managers.appChatsManager,
    appProfileManager: managers.appProfileManager,
    getAppConfig: props.getAppConfig || (() => import('@lib/apiManagerProxy').then(({default: proxy}) => proxy.getAppConfig()))
  }
});
let chat;

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const selectorOptions = computed(() => ({
  channelPeerId: props.chatId.toPeerId(true),
  managers: selectorManagers,
  participantFilterResult: (participant) => !!participant,
  peerTypes: isChannel.value ? ['channelParticipantsContacts', 'channelParticipants'] : ['channelParticipants']
}));

const sectionTitles = computed(() => (isChannel.value ? {
  contacts: 'Contacts',
  members: isBroadcast.value ? 'PeerInfo.Subscribers' : 'GroupMembers'
} : undefined));

function memberSubtitle(row) {
  return formatChatMemberSubtitle(row?.participant, t);
}

function memberBadge(row) {
  return getChatMemberRoleBadge(row?.participant, t);
}

function actions(row) {
  return getChatMemberActions({
    canChangePermissions: canChangePermissions.value,
    canManageAdmins: canManageAdmins.value,
    chat,
    myId: rootScope.myId,
    participant: row.participant,
    peerId: row.peerId
  });
}

function openAddMembers() {
  const peerId = props.chatId.toPeerId(true);
  if(props.openAddMembers) {
    void props.openAddMembers(peerId, props.tab.slider);
    return;
  }
  addChatUsers({peerId, slider: props.tab.slider});
}

async function openPeer(peerId) {
  if(props.navigation?.openPeer) return props.navigation.openPeer(peerId);
  openPeerProfile(peerId);
}

async function openChat(peerId) {
  if(props.navigation?.openPeer) return props.navigation.openPeer(peerId);
  return appImManager.setInnerPeer({peerId});
}

async function openPermissions(row, isAdmin) {
  if(props.navigation?.openPermissions) return props.navigation.openPermissions(props.chatId, row.participant, isAdmin);
  return openUserPermissionsTab(props.tab.slider, props.chatId, row.participant, isAdmin);
}

async function onAction(action, row) {
  if(action === 'message') return openChat(row.peerId);
  if(action === 'promote') return openPermissions(row, true);
  if(action === 'restrict') return openPermissions(row, false);
  if(action === 'remove') {
    await managers.appChatsManager.kickFromChat(props.chatId, row.peerId);
    selector.value?.controller.removeRow(row.peerId);
  }
}

async function onHideMembersChange(checked) {
  participantsHidden.value = checked;
  if(checked === initialParticipantsHidden.value) return;
  isTogglingHidden.value = true;
  try {
    const limitHandler = props.handleChannelsTooMuch || handleChannelsTooMuch;
    await limitHandler(() => controller.toggleParticipantsHidden(checked));
    initialParticipantsHidden.value = checked;
  } catch(error) {
    console.error('toggleParticipantsHidden error', error);
    participantsHidden.value = !checked;
  } finally {
    isTogglingHidden.value = false;
  }
}

function clearLoadingTimer() {
  if(loadingTimer !== undefined) {
    window.clearTimeout(loadingTimer);
    loadingTimer = undefined;
  }
}

async function initialize() {
  if(isLoading.value) return;
  clearLoadingTimer();
  isLoading.value = true;
  showLoading.value = false;
  loadError.value = false;
  loadingTimer = window.setTimeout(() => {
    loadingTimer = undefined;
    if(!lifecycle.disposed && isLoading.value) showLoading.value = true;
  }, LOADING_DELAY_MS);
  try {
    const state = await controller.load();
    if(!state || lifecycle.disposed) return;
    chat = state.chat;
    isBroadcast.value = !!state.isBroadcast;
    isChannel.value = chat?._ === 'channel';
    canAddMembers.value = state.canAddMembers;
    canHideMembers.value = state.canHideMembers;
    canChangePermissions.value = state.canChangePermissions;
    canManageAdmins.value = state.canManageAdmins;
    participantsHidden.value = state.participantsHidden;
    initialParticipantsHidden.value = state.participantsHidden;
    titleKey.value = state.titleKey;
    props.tab.title.replaceChildren(document.createTextNode(t(titleKey.value)));
    isReady.value = true;
  } catch(error) {
    if(lifecycle.disposed) return;
    console.error('chat members error', error);
    loadError.value = true;
  } finally {
    clearLoadingTimer();
    if(!lifecycle.disposed) {
      isLoading.value = false;
      showLoading.value = false;
    }
  }
}

i18n.subscribe(() => {
  languageVersion.value++;
  if(titleKey.value) props.tab.title.replaceChildren(document.createTextNode(t(titleKey.value)));
}, lifecycle);
onMounted(() => {
  props.tab.container.classList.add('edit-peer-container', 'chat-members-container');
  void initialize();
});
onBeforeUnmount(() => {
  clearLoadingTimer();
  controller.dispose();
  props.tab.container.classList.remove('edit-peer-container', 'chat-members-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
.chat-members-tab(data-testid="chat-members-tab" :data-ready="isReady ? 'true' : 'false'")
  StateBlock(
    v-if="showLoading"
    kind="loading"
    :message="t('Loading')"
    test-id="chat-members-loading"
  )
  StateBlock(
    v-else-if="loadError"
    kind="error"
    :message="t('Error')"
    :action-label="t('Retry')"
    action-test-id="chat-members-retry"
    test-id="chat-members-error"
    @action="initialize"
  )
  PeerSelector(
    v-else-if="isReady"
    ref="selector"
    :actions="actions"
    :badge="memberBadge"
    :controller-factory="selectorControllerFactory"
    :middleware="tab.middleware"
    :multi-select="false"
    :options="selectorOptions"
    :section-titles="sectionTitles"
    :subtitle="memberSubtitle"
    @action="onAction"
    @activate="(row) => openPeer(row.peerId)"
  )
  section.chat-members-hide-section(v-if="canHideMembers" data-testid="chat-members-hide-section")
    Checkbox.chat-members-hide-row(
      variant="toggle"
      :align-right="true"
      :checked="participantsHidden"
      input-test-id="chat-members-hide-members"
      :disabled="isTogglingHidden"
      @change="onHideMembersChange"
    )
      Icon(name="hide" size="lg" muted)
      span.chat-members-hide-copy
        strong {{ t('ChannelHideMembers') }}
        small {{ t('ChannelHideMembersInfo') }}
  Fab(
    v-if="canAddMembers"
    icon="addmember_filled"
    fixed
    :aria-label="t('AddMembers')"
    test-id="chat-members-add"
    @click="openAddMembers"
  )
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
:global(.chat-members-container > .sidebar-content > .scrollable),
:global(.chat-members-container > .sidebar-content > .scrollable > .vue-tab-host) {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.chat-members-tab {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.chat-members-hide-section {
  border-block-start: var(--ds-border);
  padding: var(--ds-space-3-5) var(--ds-space-5);
}

.chat-members-hide-row {
  align-items: center;
  display: flex;
  gap: var(--ds-space-4);
}

.chat-members-hide-copy {
  display: grid;
  flex: 1 1 auto;
  gap: var(--ds-space-1);
}

.chat-members-hide-copy small {
  color: var(--secondary-text-color);
}

@media (max-width: bp.$mobile-max) {
  .chat-members-tab {
    height: 100%;
  }
}
</style>
