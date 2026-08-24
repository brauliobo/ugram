<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onBeforeUnmount, onMounted, ref } from 'vue';
import appDialogsManager, { DIALOG_LIST_ELEMENT_TAG } from '@lib/appDialogsManager';
import ButtonCorner from '@components/buttonCorner';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { getOverlayRoot } from '@helpers/appWindow';
import { ButtonMenuSync } from '@components/buttonMenu';
import findUpTag from '@helpers/dom/findUpTag';
import positionMenu from '@helpers/positionMenu';
import contextMenuController from '@helpers/contextMenuController';
import { attachContextMenuListener } from '@helpers/dom/attachContextMenuListener';
import formatUserPhone from '@components/wrappers/formatUserPhone';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import rootScope from '@lib/rootScope';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { createBlockedUsersController } from '@components/sidebarLeft/tabs/blockedUsersController';
const props = defineProps({
    tab: { type: Object, required: true },
    peerIds: { type: Array, required: true }
});
const listHost = ref();
const caption = ref();
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const managerAccess = createManagerAccess(props.tab.managers);
const usersManager = managerAccess.get('appUsersManager');
let list;
let menuElement;
let addButton;
let target;
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
const listAdapter = {
    count: () => (list === null || list === void 0 ? void 0 : list.childElementCount) || 0,
    has: (peerId) => !!(list === null || list === void 0 ? void 0 : list.querySelector(`[data-peer-id="${peerId}"]`)),
    add: (peerId, append) => {
        const dialogElement = appDialogsManager.addDialogNew({
            peerId,
            container: list,
            rippleEnabled: true,
            avatarSize: 'abitbigger',
            append,
            wrapOptions: {
                middleware: props.tab.middleware
            }
        });
        dialogElement.container.dialogElement = dialogElement;
        void updateSubtitle(dialogElement, peerId);
    },
    remove: (peerId) => {
        var _a;
        const element = list === null || list === void 0 ? void 0 : list.querySelector(`[data-peer-id="${peerId}"]`);
        (_a = element === null || element === void 0 ? void 0 : element.dialogElement) === null || _a === void 0 ? void 0 : _a.remove();
    }
};
function updateSubtitle(dialogElement, peerId) {
    return __awaiter(this, void 0, void 0, function* () {
        const user = yield usersManager.getUser(peerId.toUserId());
        if (!user || lifecycle.disposed)
            return;
        const usernames = getPeerActiveUsernames(user);
        const username = usernames[0];
        if (user.pFlags.bot)
            dialogElement.dom.lastMessageSpan.append('@' + username);
        else if (user.phone)
            dialogElement.dom.lastMessageSpan.textContent = formatUserPhone(user.phone);
        else
            dialogElement.dom.lastMessageSpan.append(username ? '@' + username : getUserStatusString(user));
    });
}
const controller = createBlockedUsersController({
    peerIds: props.peerIds,
    getBlocked: (offset, limit) => usersManager.getBlocked(offset, limit),
    toggleBlock: (peerId, block) => usersManager.toggleBlock(peerId, block),
    list: listAdapter,
    eventSource: rootScope
});
onMounted(() => {
    var _a;
    props.tab.container.classList.add('blocked-users-container');
    props.tab.scrollable.container.classList.add('chatlist-container');
    list = appDialogsManager.createChatList();
    list.dataset.testid = 'blocked-users-list';
    (_a = listHost.value) === null || _a === void 0 ? void 0 : _a.replaceWith(list);
    addButton = ButtonCorner({ icon: 'add', className: 'is-visible' });
    props.tab.content.append(addButton);
    attachClickEvent(addButton, () => {
        void import('@components/popups/pickUser').then(({ default: showPickUserPopup }) => {
            showPickUserPopup({
                titleLangKey: 'BlockedUsers',
                peerType: ['contacts'],
                placeholder: 'BlockModal.Search.Placeholder',
                onSelect: (chosen) => controller.block(chosen[0].peerId)
            });
        });
    }, { listenerSetter: props.tab.listenerSetter });
    menuElement = ButtonMenuSync({
        buttons: [{
                icon: 'lockoff',
                text: 'Unblock',
                onClick: () => controller.unblock(target.dataset.peerId.toPeerId()),
                options: { listenerSetter: props.tab.listenerSetter }
            }]
    });
    menuElement.id = 'blocked-users-contextmenu';
    menuElement.dataset.testid = 'blocked-users-contextmenu';
    menuElement.classList.add('contextmenu');
    getOverlayRoot().append(menuElement);
    attachContextMenuListener({
        element: props.tab.scrollable.container,
        callback: (event) => {
            target = findUpTag(event.target, DIALOG_LIST_ELEMENT_TAG);
            if (!target)
                return;
            if (!('touches' in event))
                event.preventDefault();
            if (!('touches' in event))
                event.cancelBubble = true;
            positionMenu(event, menuElement);
            contextMenuController.openBtnMenu(menuElement);
        },
        listenerSetter: props.tab.listenerSetter
    });
    controller.start();
    props.tab.scrollable.onScrolledBottom = () => void controller.loadMore();
});
onBeforeUnmount(() => {
    lifecycle.dispose();
    controller.dispose();
    props.tab.scrollable.onScrolledBottom = null;
    menuElement === null || menuElement === void 0 ? void 0 : menuElement.remove();
    addButton === null || addButton === void 0 ? void 0 : addButton.remove();
    props.tab.container.classList.remove('blocked-users-container');
});</script>

<template lang="pug">
div.blocked-users-tab(data-testid="blocked-users-tab")
  .sidebar-left-section-container
    .sidebar-left-section-caption.sidebar-left-section-content(ref="caption")
      | {{ t('BlockedUsersInfo') }}
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(ref="listHost" data-testid="blocked-users-list")
</template>
