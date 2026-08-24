<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {Middleware} from '@helpers/middleware';
import type Scrollable from '@components/scrollable';
import type {AppManagers} from '@lib/managers';
import type ListenerSetter from '@helpers/listenerSetter';
import type {LangPackKey} from '@lib/langPack';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import appDialogsManager, {DIALOG_LIST_ELEMENT_TAG} from '@lib/appDialogsManager';
import ButtonCorner from '@components/buttonCorner';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {getOverlayRoot} from '@helpers/appWindow';
import {ButtonMenuSync} from '@components/buttonMenu';
import findUpTag from '@helpers/dom/findUpTag';
import positionMenu from '@helpers/positionMenu';
import contextMenuController from '@helpers/contextMenuController';
import {attachContextMenuListener} from '@helpers/dom/attachContextMenuListener';
import formatUserPhone from '@components/wrappers/formatUserPhone';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import rootScope from '@lib/rootScope';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {createBlockedUsersController} from '@components/sidebarLeft/tabs/blockedUsersController';

export type BlockedUsersTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  middleware: Middleware,
  managers: AppManagers,
  listenerSetter: ListenerSetter,
  scrollable: Scrollable
};

const props = defineProps<{
  tab: BlockedUsersTabBridge,
  peerIds: PeerId[]
}>();

const listHost = ref<HTMLDivElement>();
const caption = ref<HTMLDivElement>();
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const managerAccess = createManagerAccess(props.tab.managers);
const usersManager = managerAccess.get('appUsersManager');
let list: HTMLElement;
let menuElement: HTMLElement;
let addButton: HTMLElement;
let target: HTMLElement;

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const listAdapter = {
  count: () => list?.childElementCount || 0,
  has: (peerId: PeerId) => !!list?.querySelector(`[data-peer-id="${peerId}"]`),
  add: (peerId: PeerId, append: boolean) => {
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
    (dialogElement.container as any).dialogElement = dialogElement;
    void updateSubtitle(dialogElement, peerId);
  },
  remove: (peerId: PeerId) => {
    const element = list?.querySelector(`[data-peer-id="${peerId}"]`) as any;
    element?.dialogElement?.remove();
  }
};

async function updateSubtitle(dialogElement: any, peerId: PeerId) {
  const user = await usersManager.getUser(peerId.toUserId());
  if(!user || lifecycle.disposed) return;

  const usernames = getPeerActiveUsernames(user);
  const username = usernames[0];
  if(user.pFlags.bot) dialogElement.dom.lastMessageSpan.append('@' + username);
  else if(user.phone) dialogElement.dom.lastMessageSpan.textContent = formatUserPhone(user.phone);
  else dialogElement.dom.lastMessageSpan.append(username ? '@' + username : getUserStatusString(user));
}

const controller = createBlockedUsersController({
  peerIds: props.peerIds,
  getBlocked: (offset, limit) => usersManager.getBlocked(offset, limit),
  toggleBlock: (peerId, block) => usersManager.toggleBlock(peerId, block),
  list: listAdapter,
  eventSource: rootScope
});

onMounted(() => {
  props.tab.container.classList.add('blocked-users-container');
  props.tab.scrollable.container.classList.add('chatlist-container');
  list = appDialogsManager.createChatList();
  list.dataset.testid = 'blocked-users-list';
  listHost.value?.replaceWith(list);

  addButton = ButtonCorner({icon: 'add', className: 'is-visible'});
  props.tab.content.append(addButton);
  attachClickEvent(addButton, () => {
    void import('@components/popups/pickUser').then(({default: showPickUserPopup}) => {
      showPickUserPopup({
        titleLangKey: 'BlockedUsers',
        peerType: ['contacts'],
        placeholder: 'BlockModal.Search.Placeholder',
        onSelect: (chosen) => controller.block(chosen[0].peerId)
      });
    });
  }, {listenerSetter: props.tab.listenerSetter});

  menuElement = ButtonMenuSync({
    buttons: [{
      icon: 'lockoff',
      text: 'Unblock',
      onClick: () => controller.unblock(target.dataset.peerId.toPeerId()),
      options: {listenerSetter: props.tab.listenerSetter}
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
      if(!target) return;

      if(!('touches' in event)) event.preventDefault();
      if(!('touches' in event)) event.cancelBubble = true;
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
  menuElement?.remove();
  addButton?.remove();
  props.tab.container.classList.remove('blocked-users-container');
});
</script>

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
