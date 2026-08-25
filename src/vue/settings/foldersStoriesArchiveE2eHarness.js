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
import StoryViewer from '@components/stories/StoryViewer.vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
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
function mountComponent(component, target, props, mode = VueRegionMode.PURE_VAPOR) {
    return mountVueRegion({component, target, props, mode});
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
    host.mount = mountComponent(ChatFoldersTab, host.target, {
            tab,
            payload: { filters },
            navigation,
            settings: {
                tabsInSidebar: false,
                setTabsInSidebar: (value) => __awaiter(this, void 0, void 0, function* () {
                    state.settingsChanges.push(value);
                })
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
    host.mount = mountComponent(EditFolderTab, host.target, {
            tab,
            payload: { initFilter: initial },
            navigation,
            deleteFolder: () => __awaiter(this, void 0, void 0, function* () {
                state.deleted++;
            })
    }, VueRegionMode.VAPOR_WITH_VDOM);
    window.__foldersStoriesArchiveVueE2E = state;
    return state;
}
function story(id, pinned = true, pinnedIndex) {
    return { _: 'storyItem', id, date: id, pFlags: { pinned }, pinnedIndex, media: { photo: {} } };
}
function createStoryEvents() {
    const listeners = new Map();
    return {
        addEventListener(name, listener) {
            const values = listeners.get(name) || new Set();
            values.add(listener);
            listeners.set(name, values);
        },
        removeEventListener(name, listener) {
            listeners.get(name)?.delete(listener);
        },
        emit(name, payload) {
            listeners.get(name)?.forEach((listener) => listener(payload));
        },
        count() {
            return [...listeners.values()].reduce((total, values) => total + values.size, 0);
        }
    };
}
function mountMyStoriesScenario(scenario) {
    const host = createHost('my-stories-e2e-host');
    const events = createStoryEvents();
    let resolveInitial;
    let rejectInitial;
    const initial = new Promise((resolve, reject) => {
        resolveInitial = resolve;
        rejectInitial = reject;
    });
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
        viewerTarget: undefined,
        moved: undefined,
        pinned: undefined,
        deletePayload: undefined,
        confirmCount: undefined,
        eventListeners: () => events.count(),
        resolveSuccess: () => resolveInitial({ count: 3, stories: [story(3), story(2)] }),
        resolveEmpty: () => resolveInitial({ count: 0, stories: [] }),
        resolveError: () => rejectInitial(new Error('offline')),
        liveAdd: () => events.emit('story_new', { peerId: 99, story: story(4) }),
        liveUpdate: () => events.emit('story_update', { peerId: 99, story: story(2, true, 0), modifiedPinnedToTop: true }),
        liveDelete: () => events.emit('story_deleted', { peerId: 99, id: 3 }),
        clearCount: 0,
        archiveDestroyed: 0,
        destroy: () => finish(host, state)
    };
    states.set(host, state);
    let loadCount = 0;
    const storiesManager = {
        getPinnedStories: async () => {
            loadCount++;
            state.storyLoaded++;
            if(loadCount === 1)
                return initial;
            return { count: 3, stories: [story(1)] };
        },
        getStoriesArchive: async () => initial,
        hasRights: async () => true,
        cantPinDeleteStories: async () => ({ cantPin: false, cantDelete: false }),
        togglePinned: async (_peerId, ids, pinned) => {
            state.moved = { ids, pinned };
            ids.forEach((id) => events.emit('story_update', { peerId: 99, story: story(id, pinned), modifiedPinned: true }));
        },
        togglePinnedToTop: async (_peerId, ids, pinned) => {
            state.pinned = { ids, pinned };
            ids.forEach((id, index) => events.emit('story_update', { peerId: 99, story: story(id, true, index), modifiedPinnedToTop: true }));
        },
        deleteStories: async (_peerId, ids) => {
            state.deletePayload = ids;
            ids.forEach((id) => events.emit('story_deleted', { peerId: 99, id }));
        }
    };
    const navigation = {
        openArchive: async () => {
            state.archiveOpened++;
        },
        openStory: (payload) => state.viewerTarget = { id: payload.id, index: payload.index, neighbors: payload.stories.map(({ id }) => id) }
    };
    const tab = baseTab(host);
    host.mount = mountComponent(MyStoriesTab, host.target, {
            tab,
            payload: { animationData: Promise.resolve(undefined) },
            adapter: {
                peerId: 99,
                storiesManager,
                events,
                resolvePreview: async () => undefined,
                loadAnimation: async () => () => state.storyDestroyed++,
                confirmDelete: async (count) => {
                    state.confirmCount = count;
                    return true;
                }
            },
            navigation
    });
    window.__foldersStoriesArchiveVueE2E = state;
    if(scenario === 'empty')
        state.resolveEmpty();
    else if(scenario === 'error')
        state.resolveError();
    return state;
}
export function mountMyStoriesE2E() {
    return mountMyStoriesScenario('success');
}
export function mountMyStoriesEmptyE2E() {
    return mountMyStoriesScenario('empty');
}
export function mountMyStoriesErrorE2E() {
    return mountMyStoriesScenario('error');
}
export function mountStoryViewerE2E() {
    const host = createHost('story-viewer-e2e-host');
    const listeners = new Set();
    const state = {
        kind: 'story-viewer',
        closed: 0,
        index: 1,
        destroy: () => finish(host, state)
    };
    const snapshot = () => ({
        index: state.index,
        total: 3,
        caption: state.index === 1 ? 'Second story' : '',
        loading: false,
        error: undefined,
        hasPrevious: state.index > 0,
        hasNext: state.index < 2
    });
    const controller = {
        getSnapshot: snapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(snapshot());
            return () => listeners.delete(listener);
        },
        mount(mediaHost) {
            const media = document.createElement('div');
            media.dataset.testid = 'story-viewer-media';
            media.textContent = 'story media';
            mediaHost.append(media);
        },
        move(delta) {
            const next = state.index + delta;
            if(next < 0 || next > 2)
                return false;
            state.index = next;
            listeners.forEach((listener) => listener(snapshot()));
            return true;
        },
        close: () => state.closed++,
        handleKeydown(event) {
            if(event.key === 'Escape')
                state.closed++;
            else if(event.key === 'ArrowLeft')
                this.move(-1);
            else if(event.key === 'ArrowRight')
                this.move(1);
        },
        dispose: () => listeners.clear()
    };
    states.set(host, state);
    host.mount = mountComponent(StoryViewer, host.target, {controller});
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
        markedRead: 0,
        settingsOpened: 0,
        destroy: () => finish(host, state)
    };
    states.set(host, state);
    const adapter = {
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
                subscribe: (listener) => {
                    listener(2);
                    return () => { };
                },
                destroy: () => {
                    state.archiveDestroyed++;
                }
            });
        }),
        setActiveFilter: (filterId) => __awaiter(this, void 0, void 0, function* () {
            state.activeFilter = filterId;
        }),
        markAllAsRead: () => state.markedRead++,
        openSettings: () => state.settingsOpened++
    };
    const tab = baseTab(host);
    host.mount = mountComponent(ArchivedTab, host.target, {
            tab,
            payload: { previousFilterId: FOLDER_ID_ALL },
            adapter
    });
    window.__foldersStoriesArchiveVueE2E = state;
    return state;
}
