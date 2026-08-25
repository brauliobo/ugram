import {mountVue} from '@/vue';
import FoldersSidebar from '@components/sidebarLeft/foldersSidebarContent/FoldersSidebar.vue';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import useHasFoldersSidebar from '@stores/foldersSidebar';
import {createFoldersAdapter} from '@/vue/adapters/folders';

const STORAGE_KEY = 'folder-reorder-e2e-order';
const DEFAULT_ORDER = [0, 2, 3, 4];

function makeItem(id) {
    return {
        id,
        name: id === 0 ? 'All Chats' : `Folder ${id}`,
        chatsCount: 1,
        emojiIcon: id === 2 ? '🧭' : undefined,
        notifications: {count: id, muted: false}
    };
}

function readOrder() {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : DEFAULT_ORDER;
}

export function mountFolderReorderE2eHarness() {
    const [, setHasFoldersSidebar] = useHasFoldersSidebar();
    setHasFoldersSidebar(true);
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

    const source = createObservableSnapshot({
        selectedFolderId: 0,
        folderItems: readOrder().map(makeItem),
        isPremium: false,
        onClick: undefined,
        selectedFolderIndex: 0
    });
    const foldersAdapter = createFoldersAdapter(source);
    let mountHandle;
    let mounts = 0;
    let unmounts = 0;
    let writes = 0;
    const updateOrder = (order) => {
        source.setSnapshot((snapshot) => {
            const byId = new Map(snapshot.folderItems.map((item) => [item.id, item]));
            return {...snapshot, folderItems: order.map((id) => byId.get(id) || makeItem(id))};
        });
        reflected.value = order.join(',');
        reflected.textContent = order.join(',');
    };
    const mount = () => {
        mountHandle = mountVue({
            component: FoldersSidebar,
            target: sidebar,
            props: {
                foldersAdapter,
                onFolderClick: (id) => source.setSnapshot((snapshot) => ({...snapshot, selectedFolderId: id})),
                onFolderOrderPreview: updateOrder,
                onFolderOrderCommit: (order) => {
                    writes++;
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
                    updateOrder(order);
                },
                onAddFolders: () => undefined,
                onOpenFolders: () => undefined,
                onMounted: () => mounts++,
                onUnmounted: () => unmounts++
            }
        });
    };
    updateOrder(readOrder());
    mount();

    window.__folderReorderE2E = {
        destroy() {
            setHasFoldersSidebar(false);
            mountHandle.unmount();
            root.remove();
            delete window.__folderReorderE2E;
        },
        getState() {
            return {order: source.getSnapshot().folderItems.map(({id}) => id), writes};
        },
        getLifecycle() {
            return {mounts, unmounts};
        },
        mountRail() {
            mount();
        },
        remount() {
            mountHandle.unmount();
            updateOrder(readOrder());
            mount();
        },
        reset() {
            localStorage.removeItem(STORAGE_KEY);
            mounts = 0;
            unmounts = 0;
            writes = 0;
            updateOrder(DEFAULT_ORDER);
        },
        setItem(id, patch) {
            source.setSnapshot((snapshot) => ({
                ...snapshot,
                folderItems: snapshot.folderItems.map((item) => item.id === id ? {...item, ...patch} : item)
            }));
        },
        unmountRail() {
            mountHandle.unmount();
        }
    };

    return window.__folderReorderE2E;
}
