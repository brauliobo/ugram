import createFolderContextMenu from '@helpers/dom/createFolderContextMenu';
import pause from '@helpers/schedulers/pause';
import {logger, LogTypes} from '@lib/logger';
import rootScope from '@lib/rootScope';
import appDialogsManager from '@lib/appDialogsManager';
import appSidebarLeft from '@components/sidebarLeft';
import {AppChatFoldersTab, AppEditFolderTab} from '@components/solidJsTabs/tabs';
import {foldersSource} from '@stores/folders';
import {mountVueRegion, VueRegionMode} from '@/vue';
import FoldersSidebar from '@components/sidebarLeft/foldersSidebarContent/FoldersSidebar.vue';

const log = logger('FoldersSidebarContent', LogTypes.Debug);

export function renderFoldersSidebarContent(parentEl, middleware) {
  const {applyFolderOrder, requestFolderOrder} = foldersSource;
  const foldersSidebar = document.createElement('div');
  foldersSidebar.id = 'folders-sidebar';
  foldersSidebar.className = 'folders-sidebar sidebar-left-common ugram-shell-pane ugram-shell-folders-pane';
  parentEl.insertBefore(foldersSidebar, parentEl.firstChild);
  let contextMenu;
  let openingChatFolders = false;

  const teardownMountedSubtree = () => {
    contextMenu?.destroy();
    contextMenu = undefined;
  };
  const onMounted = ({scrollable}) => {
    teardownMountedSubtree();
    contextMenu = createFolderContextMenu({
      appSidebarLeft,
      appDialogsManager,
      AppChatFoldersTab,
      AppEditFolderTab,
      managers: rootScope.managers,
      className: 'folders-sidebar__folder-item',
      listenTo: scrollable
    });
  };
  const onFolderClick = async(folderId) => {
    const {folderItems, onClick} = foldersSource.getSnapshot();
    const index = folderItems.findIndex(({filter}) => filter.id === folderId);
    if(!await onClick(index))
      return;
    const hasSomethingOpen = appSidebarLeft.hasSomethingOpenInside();
    appSidebarLeft.closeEverythingInside();
    if(hasSomethingOpen)
      await pause(300);
  };
  const onAddFolders = (folderId) => contextMenu?.openSettingsForFilter(folderId);
  const onOpenFolders = () => {
    if(openingChatFolders || appSidebarLeft.getTab(AppChatFoldersTab))
      return;
    openingChatFolders = true;
    appSidebarLeft.closeTabsBefore(() => {
      const tab = appSidebarLeft.createTab(AppChatFoldersTab);
      tab.open(AppChatFoldersTab.getInitArgs()).finally(() => openingChatFolders = false);
    });
  };
  const mountHandle = mountVueRegion({
    component: FoldersSidebar,
    target: foldersSidebar,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      onFolderClick,
      onFolderOrderPreview: applyFolderOrder,
      onFolderOrderCommit: requestFolderOrder,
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
    foldersSidebar.remove();
    log.debug('Unmounted Vue FoldersSidebar');
  });
}
