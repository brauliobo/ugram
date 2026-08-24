import '@helpers/peerIdPolyfill';
import {mountVue, type VueMountHandle} from '@/vue';
import {getMiddleware} from '@helpers/middleware';
import ListenerSetter from '@helpers/listenerSetter';
import rootScope from '@lib/rootScope';
import appDialogsManager from '@lib/appDialogsManager';
import ContactsTab from '@components/sidebarLeft/tabs/contacts.vue';
import BlockedUsersTab from '@components/sidebarLeft/tabs/blockedUsers.vue';
import type {AppManagers} from '@lib/managers';

function createDialog(options: any) {
  const element = document.createElement('li');
  element.className = 'row dialog-list-item';
  element.dataset.peerId = String(options.peerId);
  const lastMessageSpan = document.createElement('span');
  const title = document.createElement('span');
  element.append(title, lastMessageSpan);
  if(options.container && typeof options.container.append === 'function') {
    options.container.append(element);
  }

  const dialogElement = {
    container: element,
    dom: {listEl: element, lastMessageSpan},
    titleRight: document.createElement('span'),
    remove() {
      element.remove();
    }
  };
  (element as any).dialogElement = dialogElement;
  return dialogElement;
}

function createManagers() {
  const users = new Map<number, any>([
    [11, {id: 11, pFlags: {}, username: 'ada'}],
    [12, {id: 12, pFlags: {}, username: 'linus'}],
    [13, {id: 13, pFlags: {}, username: 'grace'}],
    [21, {id: 21, pFlags: {}, username: 'blocked-one'}],
    [22, {id: 22, pFlags: {}, username: 'blocked-two'}]
  ]);

  const appUsersManager = {
    getContactsPeerIds: async(query?: string) => {
      if(query) return [11 as PeerId];
      return [11 as PeerId, 12 as PeerId, 13 as PeerId];
    },
    isContact: async(userId: UserId) => userId === 11 || userId === 12 || userId === 13,
    getUser: async(userId: UserId) => users.get(Number(userId)),
    getUserStatusForSort: () => 1,
    getBlocked: async() => ({count: 2, peerIds: [22 as PeerId]}),
    toggleBlock: async(peerId: PeerId, blocked: boolean) => {
      rootScope.dispatchEvent('peer_block', {peerId, blocked});
    }
  };

  return {appUsersManager} as unknown as AppManagers;
}

function createTab(managers: AppManagers, middleware: ReturnType<ReturnType<typeof getMiddleware>['get']>) {
  const container = document.createElement('div');
  const header = document.createElement('div');
  const title = document.createElement('div');
  header.append(title);
  const content = document.createElement('div');
  const listenerSetter = new ListenerSetter();
  const scrollable = {
    container: document.createElement('div'),
    onScrolledBottom: null as (() => void) | null,
    onScroll: () => {}
  };
  container.append(header, content, scrollable.container);
  document.body.append(container);
  return {
    header,
    title,
    content,
    listenerSetter,
    managers,
    middleware,
    container,
    scrollable,
    close: () => true,
    setConfirmationGuard: () => {}
  } as any;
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
  (appDialogsManager as any).createChatList = () => {
    const list = document.createElement('ul');
    list.className = 'chatlist';
    return list;
  };
  (appDialogsManager as any).addDialogNew = createDialog;
  (appDialogsManager as any).setListClickListener = () => {};

  const middlewareHelper = getMiddleware();
  const managers = createManagers();
  const contactsTab = createTab(managers, middlewareHelper.get());
  const blockedTab = createTab(managers, middlewareHelper.get());
  const mounts: VueMountHandle[] = [
    mountVue({component: ContactsTab, target: contactsHost, props: {tab: contactsTab}}),
    mountVue({component: BlockedUsersTab, target: blockedHost, props: {tab: blockedTab, peerIds: [21 as PeerId]}})
  ];

  const state = {
    dispatchPeerBlock(peerId: PeerId, blocked: boolean) {
      rootScope.dispatchEvent('peer_block', {peerId, blocked});
    },
    destroy() {
      mounts.forEach((mount) => mount.unmount());
      contactsTab.listenerSetter.removeAll();
      blockedTab.listenerSetter.removeAll();
      middlewareHelper.destroy();
      contactsTab.container.remove();
      blockedTab.container.remove();
      contactsHost.remove();
      blockedHost.remove();
      appDialogsManager.createChatList = originalCreateChatList;
      appDialogsManager.addDialogNew = originalAddDialogNew;
      appDialogsManager.setListClickListener = originalSetListClickListener;
    }
  };

  (window as any).__contactsBlockedUsersVueE2E = state;
  return state;
}
