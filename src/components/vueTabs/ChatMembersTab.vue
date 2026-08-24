<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
import { handleChannelsTooMuch } from '@components/popups/channelsTooMuch';
import addChatUsers from '@components/addChatUsers';
import ButtonCorner from '@components/buttonCorner';
import CheckboxField from '@components/checkboxField';
import Row from '@components/row';
import SettingSection from '@components/settingSection';
import { getMiddleware } from '@helpers/middleware';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { createSelectorForParticipants } from '@components/sidebarRight/tabs/participantsSelector';
import { createChatMembersController } from '@components/vueTabs/chatMembersModel';
const props = defineProps({
    tab: { type: Object, required: true },
    chatId: { type: [String, Number], required: true },
    managers: { type: Object, required: false },
    selectorManagers: { type: null, required: false },
    selectorFactory: { type: Function, required: false },
    contextMenuFactory: { type: Function, required: false },
    openAddMembers: { type: Function, required: false },
    handleChannelsTooMuch: { type: Function, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
    appChatsManager: managerAccess.get('appChatsManager'),
    appProfileManager: managerAccess.get('appProfileManager'),
    getAppConfig: () => import('@lib/apiManagerProxy').then(({ default: apiManagerProxy }) => apiManagerProxy.getAppConfig())
};
const selectorManagers = props.selectorManagers || props.tab.managers;
const selectorFactory = props.selectorFactory || createSelectorForParticipants;
const contextMenuFactory = props.contextMenuFactory || createParticipantContextMenu;
const controller = createChatMembersController({
    chatId: props.chatId,
    managers
});
const selectorHost = ref();
const isReady = ref(false);
const canAddMembers = ref(false);
const canHideMembers = ref(false);
const participantsHidden = ref(false);
const isTogglingHidden = ref(false);
const languageVersion = ref(0);
let selector;
let selectorMiddleware;
let contextMenu;
let addButton;
let hideSection;
let hideCheckbox;
let initialParticipantsHidden = false;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function setTitle(key) {
    props.tab.title.replaceChildren(document.createTextNode(t(key)));
}
function openAddMembers() {
    const peerId = props.chatId.toPeerId(true);
    if (props.openAddMembers) {
        void props.openAddMembers(peerId, props.tab.slider);
        return;
    }
    addChatUsers({ peerId, slider: props.tab.slider });
}
function createAddButton() {
    if (!canAddMembers.value)
        return;
    addButton = ButtonCorner({ icon: 'addmember_filled', className: 'is-visible' });
    addButton.dataset.testid = 'chat-members-add';
    attachClickEvent(addButton, openAddMembers, { listenerSetter: props.tab.listenerSetter });
    props.tab.content.append(addButton);
}
function onHideMembersChange(event) {
    const checked = event.currentTarget.checked;
    participantsHidden.value = checked;
    if (checked === initialParticipantsHidden)
        return;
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
    if (!canHideMembers.value || !selector)
        return;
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
    selector.scrollable.append(hideSection.container, selector.scrollable.container.lastElementChild);
}
function initialize() {
    return __awaiter(this, void 0, void 0, function* () {
        const state = yield controller.load();
        if (!state || lifecycle.disposed)
            return;
        setTitle(state.titleKey);
        canAddMembers.value = state.canAddMembers;
        canHideMembers.value = state.canHideMembers;
        participantsHidden.value = state.participantsHidden;
        initialParticipantsHidden = state.participantsHidden;
        isReady.value = true;
        createAddButton();
        yield nextTick();
        if (lifecycle.disposed || !selectorHost.value || !selectorManagers)
            return;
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
        yield result.loadPromise;
    });
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('edit-peer-container', 'chat-members-container');
    void initialize().catch((error) => console.error('chat members error', error));
});
onBeforeUnmount(() => {
    contextMenu === null || contextMenu === void 0 ? void 0 : contextMenu.destroy();
    selector === null || selector === void 0 ? void 0 : selector.destroy();
    selectorMiddleware === null || selectorMiddleware === void 0 ? void 0 : selectorMiddleware.destroy();
    controller.dispose();
    addButton === null || addButton === void 0 ? void 0 : addButton.remove();
    hideCheckbox === null || hideCheckbox === void 0 ? void 0 : hideCheckbox.input.removeEventListener('change', onHideMembersChange);
    hideSection === null || hideSection === void 0 ? void 0 : hideSection.container.remove();
    props.tab.container.classList.remove('edit-peer-container', 'chat-members-container');
    lifecycle.dispose();
});</script>

<template lang="pug">
div.chat-members-tab(data-testid="chat-members-tab" :data-ready="isReady ? 'true' : 'false'")
  .chat-members-selector-host(ref="selectorHost")
</template>
