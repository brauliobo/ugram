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
import ChatFoldersTab from '@components/vueTabs/ChatFoldersTab.vue';
import EditFolderTab from '@components/vueTabs/EditFolderTab.vue';
import MyStoriesTab from '@components/vueTabs/MyStoriesTab.vue';
import ArchivedTab from '@components/vueTabs/ArchivedTab.vue';
import { mountVue } from '@/vue';
import { getMiddleware } from '@helpers/middleware';
import ListenerSetter from '@helpers/listenerSetter';
import { FOLDER_ID_ALL, FOLDER_ID_ARCHIVE } from '@appManagers/constants';
function inputPeer(id) {
    return { _: 'inputPeerUser', user_id: Math.abs(id), access_hash: Math.abs(id) };
}
function filter(id, title, includePeerIds = [101]) {
    return {
        _: 'dialogFilter',
        id,
        title: { _: 'textWithEntities', text: title, entities: [] },
        pFlags: {},
        pinned_peers: [],
        include_peers: includePeerIds.map(inputPeer),
        exclude_peers: [],
        pinnedPeerIds: [],
        includePeerIds,
        excludePeerIds: []
    };
}
function suggestedFilter(id, title) {
    return {
        _: 'dialogFilterSuggested',
        filter: filter(id, title),
        description: 'Suggested folder'
    };
}
function invite(url = 'https://t.me/+e2e-folder') {
    return {
        _: 'exportedChatlistInvite',
        title: 'E2E folder',
        url,
        peers: [{ _: 'peerUser', user_id: 101 }]
    };
}
function createHost(className) {
    const host = document.createElement('div');
    const target = document.createElement('div');
    const header = document.createElement('div');
    const content = document.createElement('div');
    const title = document.createElement('div');
    const scrollContainer = document.createElement('div');
    const listenerSetter = new ListenerSetter();
    const middleware = getMiddleware();
    host.className = className;
    scrollContainer.className = 'e2e-scrollable';
    host.append(target, header, content, title, scrollContainer);
    document.body.append(host);
    return { host, target, header, content, title, scrollContainer, listenerSetter, middleware };
}
function baseTab(host) {
    return {
        header: host.header,
        close: () => {
            stateFor(host).closed++;
            return true;
        },
        setConfirmationGuard: () => { },
        container: host.host,
        content: host.content,
        title: host.title,
        listenerSetter: host.listenerSetter,
        middleware: host.middleware.get(),
        scrollable: { container: host.scrollContainer, onScrolledBottom: undefined }
    };
}
const states = new WeakMap();
function stateFor(host) {
    return states.get(host);
}
function finish(host, state) {
    var _a;
    (_a = host.mount) === null || _a === void 0 ? void 0 : _a.unmount();
    host.mount = undefined;
    host.listenerSetter.removeAll();
    host.middleware.destroy();
    host.host.remove();
    states.delete(host);
    delete window.__foldersStoriesArchiveVueE2E;
}
function managersForFolders(filters, state) {
    return {
        filtersStorage: {
            getDialogFilters: () => __awaiter(this, void 0, void 0, function* () { return filters.slice(); }),
            getSuggestedDialogsFilters: () => __awaiter(this, void 0, void 0, function* () { return [suggestedFilter(8, 'Suggested')]; }),
            createDialogFilter: (next) => __awaiter(this, void 0, void 0, function* () {
                state.suggestedAdded++;
                filters.push(Object.assign(Object.assign({}, next), { id: 9 }));
            }),
            updateDialogFiltersOrder: (order) => __awaiter(this, void 0, void 0, function* () {
                state.openedFolder = order[0];
            })
        },
        dialogsStorage: {
            getFolderDialogs: () => __awaiter(this, void 0, void 0, function* () { return [{ peerId: 101 }, { peerId: -202 }]; })
        },
        appPeersManager: {
            isAnyGroup: (peerId) => __awaiter(this, void 0, void 0, function* () { return peerId === -202; }),
            isBroadcast: () => __awaiter(this, void 0, void 0, function* () { return false; })
        },
        apiManager: {
            getLimit: () => __awaiter(this, void 0, void 0, function* () { return 10; })
        }
    };
}
export function mountChatFoldersE2E() {
    const host = createHost('chat-folders-e2e-host');
    const state = {
        kind: 'folders',
        closed: 0,
        suggestedAdded: 0,
        settingsChanges: [],
        deleted: 0,
        sharedFolderOpened: 0,
        archiveOpened: 0,
        storyLoaded: 0,
        storyDestroyed: 0,
        clearCount: 0,
        archiveDestroyed: 0,
        destroy: () => finish(host, state)
    };
    states.set(host, state);
    const filters = [filter(FOLDER_ID_ALL, 'All chats'), filter(7, 'Work'), filter(FOLDER_ID_ARCHIVE, 'Archive')];
    const navigation = {
        openEditFolder: (nextFilter) => __awaiter(this, void 0, void 0, function* () {
            state.openedFolder = (nextFilter === null || nextFilter === void 0 ? void 0 : nextFilter.id) || 0;
        })
    };
    const tab = Object.assign(Object.assign({}, baseTab(host)), { managers: managersForFolders(filters, state) });
    host.mount = mountVue({
        component: ChatFoldersTab,
        target: host.target,
        props: {
            tab,
            payload: { filters },
            navigation,
            settings: {
                tabsInSidebar: false,
                setTabsInSidebar: (value) => __awaiter(this, void 0, void 0, function* () {
                    state.settingsChanges.push(value);
                })
            }
        }
    });
    window.__foldersStoriesArchiveVueE2E = state;
    return state;
}
export function mountEditFolderE2E() {
    const host = createHost('edit-folder-e2e-host');
    const initial = filter(7, 'Work');
    initial.pFlags = { contacts: true };
    const state = {
        kind: 'edit',
        closed: 0,
        suggestedAdded: 0,
        settingsChanges: [],
        deleted: 0,
        sharedFolderOpened: 0,
        archiveOpened: 0,
        storyLoaded: 0,
        storyDestroyed: 0,
        clearCount: 0,
        archiveDestroyed: 0,
        destroy: () => finish(host, state)
    };
    states.set(host, state);
    const managers = {
        filtersStorage: {
            reloadMissingPeerIds: () => __awaiter(this, void 0, void 0, function* () { }),
            getExportedInvites: () => __awaiter(this, void 0, void 0, function* () { return [invite()]; }),
            createDialogFilter: (next) => __awaiter(this, void 0, void 0, function* () { return next; }),
            updateDialogFilter: (next) => __awaiter(this, void 0, void 0, function* () {
                state.savedFilter = next;
                return next;
            }),
            exportChatlistInvite: (next) => __awaiter(this, void 0, void 0, function* () { return ({ filter: next, invite: invite('https://t.me/+new') }); }),
            deleteExportedInvite: () => __awaiter(this, void 0, void 0, function* () { })
        },
        apiManager: {
            getLimit: () => __awaiter(this, void 0, void 0, function* () { return 10; })
        }
    };
    const navigation = {
        openIncludedChats: (_filter, type, onSetFilter) => __awaiter(this, void 0, void 0, function* () {
            if (type === 'included')
                onSetFilter(Object.assign(Object.assign({}, initial), { includePeerIds: [101, 202] }));
        }),
        openSharedFolder: () => __awaiter(this, void 0, void 0, function* () {
            state.sharedFolderOpened++;
        })
    };
    const tab = Object.assign(Object.assign({}, baseTab(host)), { managers });
    host.mount = mountVue({
        component: EditFolderTab,
        target: host.target,
        props: {
            tab,
            payload: { initFilter: initial },
            navigation,
            deleteFolder: () => __awaiter(this, void 0, void 0, function* () {
                state.deleted++;
            })
        }
    });
    window.__foldersStoriesArchiveVueE2E = state;
    return state;
}
function createStoriesBridge(state) {
    return {
        createProfileList: (_a) => __awaiter(this, [_a], void 0, function* ({ onCountChange, onReady }) {
            const element = document.createElement('div');
            element.dataset.testid = 'stories-profile-list';
            element.textContent = 'Stories';
            onCountChange(1);
            onReady();
            return {
                element,
                actions: {
                    load: () => __awaiter(this, void 0, void 0, function* () {
                        state.storyLoaded++;
                        return true;
                    })
                },
                state: { canEdit: true },
                setAlbum: () => { },
                destroy: () => {
                    state.storyDestroyed++;
                    element.remove();
                }
            };
        }),
        createMenu: (_a) => __awaiter(this, [_a], void 0, function* ({ onOpenArchive }) {
            const element = document.createElement('button');
            element.type = 'button';
            element.dataset.testid = 'my-stories-menu';
            element.textContent = 'Open archive';
            element.addEventListener('click', onOpenArchive);
            return { element };
        })
    };
}
export function mountMyStoriesE2E() {
    const host = createHost('my-stories-e2e-host');
    const state = {
        kind: 'stories',
        closed: 0,
        suggestedAdded: 0,
        settingsChanges: [],
        deleted: 0,
        sharedFolderOpened: 0,
        archiveOpened: 0,
        storyLoaded: 0,
        storyDestroyed: 0,
        clearCount: 0,
        archiveDestroyed: 0,
        destroy: () => finish(host, state)
    };
    states.set(host, state);
    const navigation = {
        openArchive: () => __awaiter(this, void 0, void 0, function* () {
            state.archiveOpened++;
        })
    };
    const tab = baseTab(host);
    host.mount = mountVue({
        component: MyStoriesTab,
        target: host.target,
        props: {
            tab,
            payload: { animationData: Promise.resolve(undefined) },
            bridge: createStoriesBridge(state),
            navigation
        }
    });
    window.__foldersStoriesArchiveVueE2E = state;
    return state;
}
export function mountArchivedE2E() {
    const host = createHost('archived-e2e-host');
    const state = {
        kind: 'archive',
        closed: 0,
        suggestedAdded: 0,
        settingsChanges: [],
        deleted: 0,
        sharedFolderOpened: 0,
        archiveOpened: 0,
        storyLoaded: 0,
        storyDestroyed: 0,
        clearCount: 0,
        archiveDestroyed: 0,
        destroy: () => finish(host, state)
    };
    states.set(host, state);
    const bridge = {
        getCurrentFilterId: () => FOLDER_ID_ALL,
        createDialogList: () => __awaiter(this, void 0, void 0, function* () {
            return ({
                scrollable: {
                    container: document.createElement('div'),
                    attachBorderListeners: () => { }
                },
                clear: () => {
                    state.clearCount++;
                },
                destroy: () => {
                    state.archiveDestroyed++;
                }
            });
        }),
        setActiveFilter: (filterId) => __awaiter(this, void 0, void 0, function* () {
            state.activeFilter = filterId;
        }),
        mountStoriesList: (_a) => __awaiter(this, [_a], void 0, function* ({ container }) {
            const button = document.createElement('div');
            button.dataset.testid = 'archived-stories-list';
            button.textContent = 'Archived stories and chats';
            container.append(button);
            return {
                element: container,
                destroy: () => {
                    state.storyDestroyed++;
                    container.remove();
                }
            };
        }),
        createMenu: () => __awaiter(this, void 0, void 0, function* () {
            const element = document.createElement('button');
            element.dataset.testid = 'archived-menu';
            element.textContent = 'Archive menu';
            return { element };
        })
    };
    const tab = baseTab(host);
    host.mount = mountVue({
        component: ArchivedTab,
        target: host.target,
        props: {
            tab,
            payload: { previousFilterId: FOLDER_ID_ALL },
            bridge
        }
    });
    window.__foldersStoriesArchiveVueE2E = state;
    return state;
}
