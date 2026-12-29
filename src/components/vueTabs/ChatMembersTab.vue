<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import rootScope from '@lib/rootScope';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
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
import {appImManager} from '@lib/appImManagerInstance';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';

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
const selector = ref();
const isReady = ref(false);
const isLoading = ref(false);
const loadError = ref(false);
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
  return appImManager.setInnerPeer({peerId});
}

async function openPermissions(row, isAdmin) {
  if(props.navigation?.openPermissions) return props.navigation.openPermissions(props.chatId, row.participant, isAdmin);
  return openUserPermissionsTab(props.tab.slider, props.chatId, row.participant, isAdmin);
}

async function onAction(action, row) {
  if(action === 'message') return openPeer(row.peerId);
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

async function initialize() {
  if(isLoading.value) return;
  isLoading.value = true;
  loadError.value = false;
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
    if(!lifecycle.disposed) isLoading.value = false;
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
  controller.dispose();
  props.tab.container.classList.remove('edit-peer-container', 'chat-members-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
.chat-members-tab(data-testid="chat-members-tab" :data-ready="isReady ? 'true' : 'false'")
  .chat-members-state(v-if="isLoading" role="status" data-testid="chat-members-loading") {{ t('Loading') }}
  .chat-members-state(v-else-if="loadError" role="alert" data-testid="chat-members-error")
    span {{ t('Error') }}
    button(type="button" data-testid="chat-members-retry" @click="initialize") {{ t('Retry') }}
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
    StandardCheckbox.chat-members-hide-row(
      variant="toggle"
      :align-right="true"
      :checked="participantsHidden"
      input-test-id="chat-members-hide-members"
      :disabled="isTogglingHidden"
      @change="onHideMembersChange"
    )
      span.tgico.tgico-hide(aria-hidden="true")
      span.chat-members-hide-copy
        strong {{ t('ChannelHideMembers') }}
        small {{ t('ChannelHideMembersInfo') }}
  button.chat-members-add.btn-circle.btn-corner.z-depth-1(
    v-if="canAddMembers"
    type="button"
    data-testid="chat-members-add"
    :aria-label="t('AddMembers')"
    @click="openAddMembers"
  )
    span.tgico.tgico-addmember_filled {{ getIconContent('addmember_filled') }}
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

.chat-members-state {
  color: var(--secondary-text-color);
  display: grid;
  gap: var(--ds-space-3);
  justify-items: center;
  padding: var(--ds-space-8) var(--ds-space-5);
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

.chat-members-add {
  bottom: var(--ds-space-4);
  inset-inline-end: var(--ds-space-4);
  position: fixed;
  z-index: 3;
}

@media (max-width: bp.$mobile-max) {
  .chat-members-tab {
    height: 100%;
  }
}
</style>
