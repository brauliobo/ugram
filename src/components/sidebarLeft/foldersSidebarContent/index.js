var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createRoot } from 'solid-js';
import { reactive } from 'vue';
import createFolderContextMenu from '@helpers/dom/createFolderContextMenu';
import pause from '@helpers/schedulers/pause';
import { logger, LogTypes } from '@lib/logger';
import rootScope from '@lib/rootScope';
import appChatBackground from '@components/chat/bubbles/chatBackground';
import appSidebarLeft from '@components/sidebarLeft';
import { AppChatFoldersTab, AppEditFolderTab } from '@components/solidJsTabs/tabs';
import { useFoldersSidebarShown } from '@stores/foldersSidebar';
import useFolders from '@stores/folders';
import usePremium from '@stores/premium';
import { mountVue } from '@/vue';
import FoldersSidebar from '@components/sidebarLeft/foldersSidebarContent/FoldersSidebar.vue';
import { getFolderTitle } from '@components/sidebarLeft/foldersSidebarContent/utils';
const log = logger('FoldersSidebarContent', LogTypes.Debug);
function getFolderItemsViewModel(folderItems) {
    return folderItems.map((folder) => (Object.assign(Object.assign({}, folder), getFolderTitle(folder.filter))));
}
export function renderFoldersSidebarContent(parentEl, allNotificationsCount, _HotReloadGuardProvider, middleware) {
    const [foldersSidebarShown] = useFoldersSidebarShown();
    const { selectedFolderId, onClick, folderItems, applyFolderOrder, requestFolderOrder } = useFolders();
    const premium = usePremium();
    const state = reactive({
        visible: foldersSidebarShown(),
        allNotificationsCount: allNotificationsCount(),
        selectedFolderId: selectedFolderId(),
        folderItems: getFolderItemsViewModel(folderItems),
        isPremium: premium(),
        hasGradient: false,
        isDarkPattern: false
    });
    const foldersSidebar = document.createElement('div');
    foldersSidebar.id = 'folders-sidebar';
    foldersSidebar.className = 'folders-sidebar sidebar-left-common ugram-shell-pane ugram-shell-folders-pane';
    parentEl.insertBefore(foldersSidebar, parentEl.firstChild);
    const disposeSignals = createRoot((dispose) => {
        createEffect(() => {
            state.visible = foldersSidebarShown();
            state.allNotificationsCount = allNotificationsCount();
            state.selectedFolderId = selectedFolderId();
            state.folderItems = getFolderItemsViewModel(folderItems);
            state.isPremium = premium();
        });
        return dispose;
    });
    let contextMenu;
    let unsubscribeRenderer;
    let detachMirror;
    let openingChatFolders = false;
    const teardownMountedSubtree = () => {
        contextMenu === null || contextMenu === void 0 ? void 0 : contextMenu.destroy();
        contextMenu = undefined;
        unsubscribeRenderer === null || unsubscribeRenderer === void 0 ? void 0 : unsubscribeRenderer();
        unsubscribeRenderer = undefined;
        detachMirror === null || detachMirror === void 0 ? void 0 : detachMirror();
        detachMirror = undefined;
        state.hasGradient = false;
        state.isDarkPattern = false;
    };
    const onMounted = (refs) => {
        teardownMountedSubtree();
        contextMenu = createFolderContextMenu({
            appSidebarLeft,
            AppChatFoldersTab,
            AppEditFolderTab,
            managers: rootScope.managers,
            className: 'folders-sidebar__folder-item',
            listenTo: refs.scrollable
        });
        unsubscribeRenderer = appChatBackground.onActiveGradientRendererChange((renderer, meta) => {
            detachMirror === null || detachMirror === void 0 ? void 0 : detachMirror();
            detachMirror = undefined;
            state.hasGradient = !!renderer;
            state.isDarkPattern = !!(meta === null || meta === void 0 ? void 0 : meta.isDarkMaskPattern);
            if (renderer) {
                detachMirror = renderer.attachMirror(refs.backgroundCanvas);
            }
        });
    };
    const onFolderClick = (folderId) => __awaiter(this, void 0, void 0, function* () {
        const index = folderItems.findIndex(({ filter }) => filter.id === folderId);
        if (!(yield onClick()(index)))
            return;
        const hasSomethingOpen = appSidebarLeft.hasSomethingOpenInside();
        appSidebarLeft.closeEverythingInside();
        if (hasSomethingOpen)
            yield pause(300);
    });
    const onAddFolders = (folderId) => {
        contextMenu === null || contextMenu === void 0 ? void 0 : contextMenu.openSettingsForFilter(folderId);
    };
    const onOpenFolders = () => {
        if (openingChatFolders || appSidebarLeft.getTab(AppChatFoldersTab))
            return;
        openingChatFolders = true;
        appSidebarLeft.closeTabsBefore(() => {
            const tab = appSidebarLeft.createTab(AppChatFoldersTab);
            tab.open(AppChatFoldersTab.getInitArgs()).finally(() => {
                openingChatFolders = false;
            });
        });
    };
    const mountHandle = mountVue({
        component: FoldersSidebar,
        target: foldersSidebar,
        props: {
            state,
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
        disposeSignals();
        foldersSidebar.remove();
        log.debug('Unmounted Vue FoldersSidebar');
    });
}
