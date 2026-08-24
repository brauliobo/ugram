<script setup lang="ts">
import {nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import type AppSelectPeers from '@components/appSelectPeers';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
import {handleChannelsTooMuch} from '@components/popups/channelsTooMuch';
import addChatUsers from '@components/addChatUsers';
import ButtonCorner from '@components/buttonCorner';
import CheckboxField from '@components/checkboxField';
import Row from '@components/row';
import SettingSection from '@components/settingSection';
import {getMiddleware} from '@helpers/middleware';
import type {AppManagers} from '@lib/managers';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {createSelectorForParticipants} from '@components/sidebarRight/tabs/participantsSelector';
import {
  createChatMembersController,
  type ChatMembersContextMenuFactory,
  type ChatMembersTabBridge,
  type ChatMembersManagers,
  type ChatMembersSelectorFactory
} from '@components/vueTabs/chatMembersModel';
type ChatMembersAddMembers = (peerId: PeerId, slider: ChatMembersTabBridge['slider']) => MaybePromise<unknown>;
type ChatMembersLimitHandler = (getPromise: () => Promise<unknown>) => Promise<unknown>;

const props = defineProps<{
  tab: ChatMembersTabBridge,
  chatId: ChatId,
  managers?: ChatMembersManagers,
  selectorManagers?: AppManagers,
  selectorFactory?: ChatMembersSelectorFactory,
  contextMenuFactory?: ChatMembersContextMenuFactory,
  openAddMembers?: ChatMembersAddMembers,
  handleChannelsTooMuch?: ChatMembersLimitHandler
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
  appChatsManager: managerAccess!.get('appChatsManager'),
  appProfileManager: managerAccess!.get('appProfileManager'),
  getAppConfig: props.tab.managers?.apiManager ?
    () => props.tab.managers!.apiManager!.getAppConfig() :
    () => import('@lib/apiManagerProxy').then(({default: apiManagerProxy}) => apiManagerProxy.getAppConfig())
};
const selectorManagers = props.selectorManagers || props.tab.managers;
const selectorFactory = props.selectorFactory || createSelectorForParticipants;
const contextMenuFactory = props.contextMenuFactory || createParticipantContextMenu;
const controller = createChatMembersController({
  chatId: props.chatId,
  managers
});
const selectorHost = ref<HTMLDivElement>();
const isReady = ref(false);
const canAddMembers = ref(false);
const canHideMembers = ref(false);
const participantsHidden = ref(false);
const isTogglingHidden = ref(false);
const languageVersion = ref(0);
let selector: AppSelectPeers;
let selectorMiddleware: ReturnType<typeof getMiddleware>;
let contextMenu: ReturnType<ChatMembersContextMenuFactory>;
let addButton: HTMLButtonElement;
let hideSection: SettingSection;
let hideCheckbox: CheckboxField;
let initialParticipantsHidden = false;

function t(key: Parameters<typeof i18nAdapter.t>[0]) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function setTitle(key: Parameters<typeof i18nAdapter.t>[0]) {
  props.tab.title.replaceChildren(document.createTextNode(t(key)));
}

function openAddMembers() {
  const peerId = props.chatId.toPeerId(true);
  if(props.openAddMembers) {
    void props.openAddMembers(peerId, props.tab.slider);
    return;
  }

  addChatUsers({peerId, slider: props.tab.slider});
}

function createAddButton() {
  if(!canAddMembers.value) return;

  addButton = ButtonCorner({icon: 'addmember_filled', className: 'is-visible'});
  addButton.dataset.testid = 'chat-members-add';
  attachClickEvent(addButton, openAddMembers, {listenerSetter: props.tab.listenerSetter});
  props.tab.content.append(addButton);
}

function onHideMembersChange(event: Event) {
  const checked = (event.currentTarget as HTMLInputElement).checked;
  participantsHidden.value = checked;
  if(checked === initialParticipantsHidden) return;

  isTogglingHidden.value = true;
  hideCheckbox.input.disabled = true;
  const limitHandler = props.handleChannelsTooMuch || handleChannelsTooMuch;
  void limitHandler(() => controller.toggleParticipantsHidden(checked))
  .catch((error) => {
    console.error('toggleParticipantsHidden error', error);
    participantsHidden.value = !checked;
    hideCheckbox.setValueSilently(!checked);
  })
  .finally(() => {
    isTogglingHidden.value = false;
    hideCheckbox.input.disabled = false;
  });
}

function createHideMembersSection() {
  if(!canHideMembers.value || !selector) return;

  hideSection = new SettingSection({
    noDelimiter: true,
    caption: 'ChannelHideMembersInfo'
  });
  hideSection.container.dataset.testid = 'chat-members-hide-section';
  hideCheckbox = new CheckboxField({
    name: 'hide-members',
    toggle: true,
    checked: participantsHidden.value
  });
  hideCheckbox.input.dataset.testid = 'chat-members-hide-members';
  const row = new Row({
    titleLangKey: 'ChannelHideMembers',
    icon: 'hide',
    checkboxField: hideCheckbox
  });
  hideCheckbox.input.addEventListener('change', onHideMembersChange);
  hideSection.content.append(row.container);
  selector.scrollable.append(
    hideSection.container,
    selector.scrollable.container.lastElementChild
  );
}

async function initialize() {
  const state = await controller.load();
  if(!state || lifecycle.disposed) return;

  setTitle(state.titleKey);
  canAddMembers.value = state.canAddMembers;
  canHideMembers.value = state.canHideMembers;
  participantsHidden.value = state.participantsHidden;
  initialParticipantsHidden = state.participantsHidden;
  isReady.value = true;
  createAddButton();
  await nextTick();

  if(lifecycle.disposed || !selectorHost.value || !selectorManagers) return;

  selectorMiddleware = getMiddleware();
  const result = selectorFactory({
    appendTo: selectorHost.value,
    managers: selectorManagers,
    middleware: selectorMiddleware.get(),
    peerId: props.chatId.toPeerId(true),
    channelParticipantsUpdateFilter: (participant) => !!participant
  });
  selector = result.selector;
  createHideMembersSection();

  contextMenu = contextMenuFactory({
    chatId: props.chatId,
    listenTo: selector.scrollable.container,
    participants: selector.participants,
    slider: props.tab.slider,
    middleware: selectorMiddleware.get()
  });

  await result.loadPromise;
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(() => {
  props.tab.container.classList.add('edit-peer-container', 'chat-members-container');
  void initialize().catch((error) => console.error('chat members error', error));
});

onBeforeUnmount(() => {
  contextMenu?.destroy();
  selector?.destroy();
  selectorMiddleware?.destroy();
  controller.dispose();
  addButton?.remove();
  hideCheckbox?.input.removeEventListener('change', onHideMembersChange);
  hideSection?.container.remove();
  props.tab.container.classList.remove('edit-peer-container', 'chat-members-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.chat-members-tab(data-testid="chat-members-tab" :data-ready="isReady ? 'true' : 'false'")
  .chat-members-selector-host(ref="selectorHost")
</template>
