import {h, reactive} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import FoldersSidebar from '@components/sidebarLeft/foldersSidebarContent/FoldersSidebar.vue';
import FolderTitle from '@components/sidebarLeft/foldersSidebarContent/FolderTitle.vue';
import {createStickerMediaController} from '@components/vueTabs/stickerMediaController';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import useHasFoldersSidebar from '@stores/foldersSidebar';
import {createFoldersAdapter} from '@/vue/adapters/folders';
import StickerType from '@config/stickerType';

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
    const richTitle = document.createElement('div');
    richTitle.dataset.testid = 'folder-rich-title';
    root.append(sidebar, reflected, richTitle);
    document.body.append(root);

    const titleProps = reactive({
        color: 'folders-sidebar-item-color',
        dontAnimate: false,
        title: {
            text: 'A😀B🙂C',
            entities: [
                {_: 'messageEntityCustomEmoji', document_id: 22, offset: 4, length: 2},
                {_: 'messageEntityCustomEmoji', document_id: 11, offset: 1, length: 2}
            ]
        }
    });
    const mediaState = {
        activePlayers: 0,
        documentRequests: [],
        loadCount: 0,
        players: new Map()
    };
    const manager = {
        async getCustomEmojiDocument(documentId) {
            mediaState.documentRequests.push(documentId);
            return {_: 'document', id: documentId, sticker: StickerType.Lottie};
        }
    };
    const controllerFactory = (options) => createStickerMediaController({
        ...options,
        downloadManager: {
            async downloadMedia({media}) {
                return {documentId: media.id};
            }
        },
        lottieLoader: {
            async loadAnimationWorker(options) {
                const {container, animationData, autoplay, loop} = options;
                const player = {
                    autoplay,
                    loop,
                    removed: false,
                    onPlaybackParamsMutated() {
                        container.dataset.autoplay = String(this.autoplay);
                        container.dataset.loop = String(this.loop);
                    },
                    pause() {},
                    play() {},
                    remove() {
                        if(this.removed)
                            return;
                        this.removed = true;
                        mediaState.activePlayers--;
                    }
                };
                container.dataset.documentId = String(animationData.documentId);
                mediaState.activePlayers++;
                mediaState.loadCount++;
                mediaState.players.set(animationData.documentId, player);
                return player;
            }
        }
    });
    Object.assign(titleProps, {controllerFactory, manager});
    const titleMount = mountVueRegion({
        component: {
            setup: () => () => h(FolderTitle, titleProps)
        },
        target: richTitle,
        mode: VueRegionMode.VAPOR_WITH_VDOM
    });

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
        mountHandle = mountVueRegion({
            component: FoldersSidebar,
            target: sidebar,
            mode: VueRegionMode.PURE_VAPOR,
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
            titleMount.unmount();
            root.remove();
            delete window.__folderReorderE2E;
        },
        getState() {
            return {order: source.getSnapshot().folderItems.map(({id}) => id), writes};
        },
        getLifecycle() {
            return {mounts, unmounts};
        },
        getRichTitleState() {
            return {
                activePlayers: mediaState.activePlayers,
                documentRequests: [...mediaState.documentRequests],
                loadCount: mediaState.loadCount,
                playback: [...mediaState.players].map(([documentId, player]) => ({
                    autoplay: player.autoplay,
                    documentId,
                    loop: player.loop,
                    removed: player.removed
                }))
            };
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
        setTitleDontAnimate(dontAnimate) {
            titleProps.dontAnimate = dontAnimate;
        },
        unmountRail() {
            mountHandle.unmount();
        }
    };

    return window.__folderReorderE2E;
}
