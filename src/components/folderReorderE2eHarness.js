import {reactive} from 'vue';
import {mountVue} from '@/vue';
import FoldersSidebar from '@components/sidebarLeft/foldersSidebarContent/FoldersSidebar.vue';

const STORAGE_KEY = 'folder-reorder-e2e-order';
const DEFAULT_ORDER = [0, 2, 3, 4];

function makeItem(id) {
    return {
        id,
        name: id === 0 ? 'All Chats' : `Folder ${id}`,
        chatsCount: 1,
        notifications: {count: id, muted: false}
    };
}

function readOrder() {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : DEFAULT_ORDER;
}

export function mountFolderReorderE2eHarness() {
    const root = document.createElement('div');
    root.dataset.testid = 'folder-reorder-harness';
    const sidebar = document.createElement('aside');
    sidebar.className = 'folders-sidebar sidebar-left-common ugram-shell-pane ugram-shell-folders-pane';
    sidebar.style.setProperty('--page-chats-padding', '8px');
    sidebar.style.setProperty('--ugram-ux-shell-folder-rail-width', '72px');
    const reflected = document.createElement('output');
    reflected.dataset.testid = 'folder-order-reflection';
    root.append(sidebar, reflected);
    document.body.append(root);

    const state = reactive({
        visible: innerWidth > 925,
        selectedFolderId: 0,
        folderItems: readOrder().map(makeItem),
        isPremium: false
    });
    let mountHandle;
    let writes = 0;
    const updateOrder = (order) => {
        const byId = new Map(state.folderItems.map((item) => [item.id, item]));
        state.folderItems = order.map((id) => byId.get(id) || makeItem(id));
        reflected.value = order.join(',');
        reflected.textContent = order.join(',');
    };
    const mount = () => {
        mountHandle = mountVue({
            component: FoldersSidebar,
            target: sidebar,
            props: {
                state,
                onFolderClick: (id) => state.selectedFolderId = id,
                onFolderOrderPreview: updateOrder,
                onFolderOrderCommit: (order) => {
                    writes++;
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
                    updateOrder(order);
                },
                onAddFolders: () => undefined,
                onOpenFolders: () => undefined,
                onMounted: () => undefined,
                onUnmounted: () => undefined
            }
        });
    };
    const onResize = () => state.visible = innerWidth > 925;
    window.addEventListener('resize', onResize);
    updateOrder(readOrder());
    mount();

    window.__folderReorderE2E = {
        destroy() {
            window.removeEventListener('resize', onResize);
            mountHandle.unmount();
            root.remove();
            delete window.__folderReorderE2E;
        },
        getState() {
            return {order: state.folderItems.map(({id}) => id), writes};
        },
        remount() {
            mountHandle.unmount();
            updateOrder(readOrder());
            mount();
        },
        reset() {
            localStorage.removeItem(STORAGE_KEY);
            writes = 0;
            updateOrder(DEFAULT_ORDER);
        }
    };

    return window.__folderReorderE2E;
}
