<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {Middleware} from '@helpers/middleware';
import type Scrollable from '@components/scrollable';
import type InputSearch from '@components/inputSearch';
import type ListenerSetter from '@helpers/listenerSetter';
import type {AppManagers} from '@lib/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import appDialogsManager from '@lib/appDialogsManager';
import InputSearchElement from '@components/inputSearch';
import SortedUserList from '@components/sortedUserList';
import ButtonCorner from '@components/buttonCorner';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import showCreateContactPopup from '@components/popups/createContact';
import {getMiddleware} from '@helpers/middleware';
import {IS_MOBILE} from '@environment/userAgent';
import {canFocus} from '@helpers/dom/canFocus';
import windowSize from '@helpers/windowSize';
import rootScope from '@lib/rootScope';
import {createManagerAccess} from '@/vue/adapters';
import {createContactsController} from '@components/sidebarLeft/tabs/contactsController';

export type ContactsTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  title: HTMLElement,
  listenerSetter: ListenerSetter,
  middleware: Middleware,
  managers: AppManagers,
  scrollable: Scrollable
};

const props = defineProps<{tab: ContactsTabBridge}>();
const listHost = ref<HTMLDivElement>();
const middlewareHelper = getMiddleware();
const managerAccess = createManagerAccess(props.tab.managers);
const usersManager = managerAccess.get('appUsersManager');
let inputSearch: InputSearch;
let addButton: HTMLElement;
let sortedUserList: SortedUserList;

const list = {
  clear() {
    listHost.value?.replaceChildren();
    sortedUserList = undefined;
  },
  create() {
    sortedUserList = new SortedUserList({
      managers: props.tab.managers,
      middleware: props.tab.middleware
    });
    sortedUserList.list.id = 'contacts';
    sortedUserList.list.classList.add('contacts-container');
    appDialogsManager.setListClickListener({
      list: sortedUserList.list,
      withContext: undefined,
      autonomous: true
    });
    listHost.value?.replaceChildren(sortedUserList.list);
  },
  add(peerId: PeerId) {
    sortedUserList?.add(peerId);
  },
  delete(peerId: PeerId) {
    sortedUserList?.delete(peerId);
  }
};

const controller = createContactsController({
  getContactsPeerIds: (query, includeSaved, sortBy) => usersManager.getContactsPeerIds(query, includeSaved, sortBy),
  isContact: (userId) => usersManager.isContact(userId),
  list,
  getPageSize: () => windowSize.height / 56 * 1.25 | 0,
  eventSource: rootScope
});

onMounted(() => {
  props.tab.container.id = 'contacts-container';
  addButton = ButtonCorner({icon: 'add', className: 'is-visible'});
  props.tab.content.append(addButton);
  attachClickEvent(addButton, () => showCreateContactPopup(), {listenerSetter: props.tab.listenerSetter});

  inputSearch = new InputSearchElement({
    placeholder: 'Search',
    onChange: (value) => void controller.open(value)
  });
  props.tab.title.replaceWith(inputSearch.container);
  props.tab.scrollable.onScrolledBottom = controller.loadMore;
  void controller.open();

  if(!IS_MOBILE && canFocus(true)) {
    inputSearch.input.focus();
  }
});

onBeforeUnmount(() => {
  controller.dispose();
  props.tab.scrollable.onScrolledBottom = null;
  inputSearch?.remove();
  addButton?.remove();
  middlewareHelper.clean();
});
</script>

<template lang="pug">
div.contacts-tab(data-testid="contacts-tab")
  div.contacts-list-host(ref="listHost" data-testid="contacts-list")
</template>
