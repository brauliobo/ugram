var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import '@helpers/peerIdPolyfill';
import {mountVueRegion, VueRegionMode} from '@/vue';
import { getMiddleware } from '@helpers/middleware';
import ListenerSetter from '@helpers/listenerSetter';
import appDialogsManager from '@lib/appDialogsManager';
import ContactsTab from '@components/sidebarLeft/tabs/contacts.vue';
import BlockedUsersTab from '@components/sidebarLeft/tabs/blockedUsers.vue';
import backend from '@backend';
import rootScope from '@lib/rootScope';
function createDialog(options) {
    const element = document.createElement('li');
    element.className = 'row dialog-list-item';
    element.dataset.peerId = String(options.peerId);
    const lastMessageSpan = document.createElement('span');
    const title = document.createElement('span');
    element.append(title, lastMessageSpan);
    if (options.container && typeof options.container.append === 'function') {
        options.container.append(element);
    }
    const dialogElement = {
        container: element,
        dom: { listEl: element, lastMessageSpan },
        titleRight: document.createElement('span'),
        remove() {
            element.remove();
        }
    };
    element.dialogElement = dialogElement;
    return dialogElement;
}
function patchUsersService() {
    const users = new Map([
        [11, { id: 11, pFlags: {}, username: 'ada' }],
        [12, { id: 12, pFlags: {}, username: 'linus' }],
        [13, { id: 13, pFlags: {}, username: 'grace' }],
        [21, { id: 21, pFlags: {}, username: 'blocked-one' }],
        [22, { id: 22, pFlags: {}, username: 'blocked-two' }]
    ]);
    const originalContactsList = backend.contacts.list;
    const originalIsContact = backend.users.isContact;
    const originalGetUser = backend.users.getUser;
    const originalGetUserStatusForSort = backend.users.getUserStatusForSort;
    const originalGetBlocked = backend.users.getBlocked;
    const originalSetBlocked = backend.users.setBlocked;
    backend.contacts.list = async({query} = {}) => {
      if(query)
        return [users.get(11)];
      return [users.get(11), users.get(12), users.get(13)];
    };
    backend.users.isContact = async(userId) => userId === 11 || userId === 12 || userId === 13;
    backend.users.getUser = async(userId) => users.get(Number(userId));
    backend.users.getUserStatusForSort = () => 1;
    backend.users.getBlocked = async() => ({count: 2, peerIds: [22]});
    backend.users.setBlocked = async({peerId, blocked}) => {
      rootScope.dispatchEvent('peer_block', {peerId, blocked});
    };
    return () => {
      backend.contacts.list = originalContactsList;
      backend.users.isContact = originalIsContact;
      backend.users.getUser = originalGetUser;
      backend.users.getUserStatusForSort = originalGetUserStatusForSort;
      backend.users.getBlocked = originalGetBlocked;
      backend.users.setBlocked = originalSetBlocked;
    };
}
function createTab(middleware) {
    const container = document.createElement('div');
    const header = document.createElement('div');
    const title = document.createElement('div');
    header.append(title);
    const content = document.createElement('div');
    const listenerSetter = new ListenerSetter();
    const scrollable = {
        container: document.createElement('div'),
        onScrolledBottom: null,
        onScroll: () => { }
    };
    container.append(header, content, scrollable.container);
    document.body.append(container);
    return {
        header,
        title,
        content,
        listenerSetter,
        middleware,
        container,
        scrollable,
        close: () => true,
        setConfirmationGuard: () => { }
    };
}
export function mountContactsBlockedUsersE2E() {
    const contactsHost = document.createElement('div');
    contactsHost.className = 'contacts-e2e-host';
    const blockedHost = document.createElement('div');
    blockedHost.className = 'blocked-users-e2e-host';
    document.body.append(contactsHost, blockedHost);
    const originalCreateChatList = appDialogsManager.createChatList;
    const originalAddDialogNew = appDialogsManager.addDialogNew;
    const originalSetListClickListener = appDialogsManager.setListClickListener;
    appDialogsManager.createChatList = () => {
        const list = document.createElement('ul');
        list.className = 'chatlist';
        return list;
    };
    appDialogsManager.addDialogNew = createDialog;
    appDialogsManager.setListClickListener = () => { };
    const middlewareHelper = getMiddleware();
    const restoreUsers = patchUsersService();
    const contactsTab = createTab(middlewareHelper.get());
    const blockedTab = createTab(middlewareHelper.get());
    const mounts = [
        mountVueRegion({component: ContactsTab, target: contactsHost, mode: VueRegionMode.PURE_VAPOR, props: {tab: contactsTab}}),
        mountVueRegion({component: BlockedUsersTab, target: blockedHost, mode: VueRegionMode.PURE_VAPOR, props: {tab: blockedTab, peerIds: [21]}})
    ];
    const state = {
        dispatchPeerBlock(peerId, blocked) {
            rootScope.dispatchEvent('peer_block', {peerId, blocked});
        },
        destroy() {
            mounts.forEach((mount) => mount.unmount());
            contactsTab.listenerSetter.removeAll();
            blockedTab.listenerSetter.removeAll();
            middlewareHelper.destroy();
            restoreUsers();
            contactsTab.container.remove();
            blockedTab.container.remove();
            contactsHost.remove();
            blockedHost.remove();
            appDialogsManager.createChatList = originalCreateChatList;
            appDialogsManager.addDialogNew = originalAddDialogNew;
            appDialogsManager.setListClickListener = originalSetListClickListener;
        }
    };
    window.__contactsBlockedUsersVueE2E = state;
    return state;
}
