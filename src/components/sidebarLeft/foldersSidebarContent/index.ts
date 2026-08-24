import {createEffect, createRoot, type Accessor} from 'solid-js';
import {reactive} from 'vue';
import createFolderContextMenu from '@helpers/dom/createFolderContextMenu';
import pause from '@helpers/schedulers/pause';
import {logger, LogTypes} from '@lib/logger';
import rootScope from '@lib/rootScope';
import appChatBackground from '@components/chat/bubbles/chatBackground';
import appSidebarLeft from '@components/sidebarLeft';
import {AppChatFoldersTab, AppEditFolderTab} from '@components/solidJsTabs/tabs';
import {useFoldersSidebarShown} from '@stores/foldersSidebar';
import useFolders from '@stores/folders';
import {mountVue, type VueMountHandle} from '@/vue';
import FoldersSidebar from '@components/sidebarLeft/foldersSidebarContent/FoldersSidebar.vue';
import {
  type FoldersSidebarState
} from '@components/sidebarLeft/foldersSidebarContent/folderItemModel';
import {getFolderTitle} from '@components/sidebarLeft/foldersSidebarContent/utils';
import type {Middleware} from '@helpers/middleware';

const log = logger('FoldersSidebarContent', LogTypes.Debug);

function getFolderItemsViewModel(folderItems: ReturnType<typeof useFolders>['folderItems']) {
  return folderItems.map((folder) => ({
    ...folder,
    ...getFolderTitle(folder.filter)
  }));
}

export function renderFoldersSidebarContent(
  parentEl: HTMLElement,
  allNotificationsCount: Accessor<number>,
  _HotReloadGuardProvider: unknown,
  middleware: Middleware
) {
  const [foldersSidebarShown] = useFoldersSidebarShown();
  const {selectedFolderId, onClick, folderItems} = useFolders();
  const state = reactive<FoldersSidebarState>({
    visible: foldersSidebarShown(),
    allNotificationsCount: allNotificationsCount(),
    selectedFolderId: selectedFolderId(),
    folderItems: getFolderItemsViewModel(folderItems),
    hasGradient: false,
    isDarkPattern: false
  });

  const foldersSidebar = document.createElement('div');
  foldersSidebar.id = 'folders-sidebar';
  foldersSidebar.className = 'folders-sidebar sidebar-left-common';
  parentEl.insertBefore(foldersSidebar, parentEl.firstChild);

  const disposeSignals = createRoot((dispose) => {
    createEffect(() => {
      state.visible = foldersSidebarShown();
      state.allNotificationsCount = allNotificationsCount();
      state.selectedFolderId = selectedFolderId();
      state.folderItems = getFolderItemsViewModel(folderItems);
    });
    return dispose;
  });

  let contextMenu: ReturnType<typeof createFolderContextMenu> | undefined;
  let unsubscribeRenderer: (() => void) | undefined;
  let detachMirror: (() => void) | undefined;
  let openingChatFolders = false;

  const teardownMountedSubtree = () => {
    contextMenu?.destroy();
    contextMenu = undefined;
    unsubscribeRenderer?.();
    unsubscribeRenderer = undefined;
    detachMirror?.();
    detachMirror = undefined;
    state.hasGradient = false;
    state.isDarkPattern = false;
  };

  const onMounted = (refs: {
    backgroundCanvas: HTMLCanvasElement,
    menuButton: HTMLDivElement,
    scrollable: HTMLDivElement
  }) => {
    teardownMountedSubtree();

    appSidebarLeft.createToolsMenu(refs.menuButton, {top: 8, left: 48});
    refs.menuButton.classList.add('sidebar-tools-button', 'is-visible');

    contextMenu = createFolderContextMenu({
      appSidebarLeft,
      AppChatFoldersTab,
      AppEditFolderTab,
      managers: rootScope.managers,
      className: 'folders-sidebar__folder-item',
      listenTo: refs.scrollable
    });

    unsubscribeRenderer = appChatBackground.onActiveGradientRendererChange((renderer, meta) => {
      detachMirror?.();
      detachMirror = undefined;
      state.hasGradient = !!renderer;
      state.isDarkPattern = !!meta?.isDarkMaskPattern;
      if(renderer) {
        detachMirror = renderer.attachMirror(refs.backgroundCanvas);
      }
    });
  };

  const onFolderClick = async(folderId: number) => {
    const index = folderItems.findIndex(({filter}) => filter.id === folderId);
    if(!(await onClick()(index))) return;

    const hasSomethingOpen = appSidebarLeft.hasSomethingOpenInside();
    appSidebarLeft.closeEverythingInside();
    if(hasSomethingOpen) await pause(300);
  };

  const onAddFolders = (folderId: number) => {
    contextMenu?.openSettingsForFilter(folderId);
  };

  const onOpenFolders = () => {
    if(openingChatFolders || appSidebarLeft.getTab(AppChatFoldersTab)) return;
    openingChatFolders = true;
    appSidebarLeft.closeTabsBefore(() => {
      const tab = appSidebarLeft.createTab(AppChatFoldersTab);
      tab.open(AppChatFoldersTab.getInitArgs()).finally(() => {
        openingChatFolders = false;
      });
    });
  };

  const mountHandle: VueMountHandle = mountVue({
    component: FoldersSidebar,
    target: foldersSidebar,
    props: {
      state,
      onFolderClick,
      onAddFolders,
      onOpenFolders,
      onMounted,
      onUnmounted: teardownMountedSubtree
    }
  });

  log.debug('Mounted Vue FoldersSidebar');
  middleware.onDestroy(() => {
    teardownMountedSubtree();
    mountHandle.unmount();
    disposeSignals();
    foldersSidebar.remove();
    log.debug('Unmounted Vue FoldersSidebar');
  });
}
