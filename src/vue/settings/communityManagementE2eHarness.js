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
import {mountVue} from '@/vue/bootstrap';
import { getMiddleware } from '@helpers/middleware';
import AddChatToCommunityTab from '@components/vueTabs/AddChatToCommunityTab.vue';
import AddGroupToCommunityTab from '@components/vueTabs/AddGroupToCommunityTab.vue';
import CommunityChatSettingsTab from '@components/vueTabs/CommunityChatSettingsTab.vue';
import CreateCommunityTab from '@components/vueTabs/CreateCommunityTab.vue';
import EditCommunityTab from '@components/vueTabs/EditCommunityTab.vue';
import CommunityPendingRequestsTab from '@components/vueTabs/CommunityPendingRequestsTab.vue';
const peerId = (id) => id.toPeerId(true);
const communityId = 100;
const sourcePeerId = peerId(200);
const linkedPeerId = peerId(201);
function community() {
    return {
        _: 'community',
        id: communityId,
        title: 'E2E Community',
        pFlags: { creator: true },
        default_banned_rights: { _: 'chatBannedRights', pFlags: {} }
    };
}
function full() {
    return {
        _: 'communityFull',
        id: communityId,
        about: 'Initial description',
        linked_peers: [{
                _: 'communityPeer',
                pFlags: {},
                visible: true,
                peer: { _: 'peerChannel', channel_id: 201 }
            }],
        admins_count: 2,
        kicked_count: 1,
        peer_link_requests_pending: 1
    };
}
function linkedPeer() {
    return {
        _: 'communityPeer',
        pFlags: {},
        visible: true,
        peer: { _: 'peerChannel', channel_id: 201 }
    };
}
function request(channelId = 202, visible = true) {
    return {
        _: 'communityPeerRequest',
        pFlags: visible ? { visible: true } : {},
        peer: { _: 'peerChannel', channel_id: channelId },
        requested_by: 9,
        date: 1
    };
}
function requester() {
    return {
        _: 'user',
        id: 9,
        first_name: 'E2E Requester',
        pFlags: {}
    };
}
function candidateChannel() {
    return {
        _: 'channel',
        id: 203,
        access_hash: 203,
        title: 'E2E Candidate Group',
        photo: { _: 'chatPhotoEmpty' },
        date: 1,
        pFlags: { creator: true, megagroup: true }
    };
}
function candidateBot() {
    return {
        _: 'user',
        id: 204,
        first_name: 'E2E',
        last_name: 'Bot',
        username: 'e2e_bot',
        pFlags: { bot: true }
    };
}
function createManagers(state) {
    const managers = {
        appCommunitiesManager: {
            getJoinedCommunities: () => __awaiter(this, void 0, void 0, function* () { return [community()]; }),
            createCommunity: () => __awaiter(this, void 0, void 0, function* () {
                state.createCalls++;
                state.order.push('create');
                return 300;
            }),
            getChatsToAdd: () => __awaiter(this, void 0, void 0, function* () { return [candidateChannel()]; }),
            getBotsToAdd: () => __awaiter(this, void 0, void 0, function* () { return [candidateBot()]; }),
            canManageLinkedPeers: () => __awaiter(this, void 0, void 0, function* () { return true; }),
            getPeersLimit: () => __awaiter(this, void 0, void 0, function* () { return 100; }),
            togglePeerLink: (options) => __awaiter(this, void 0, void 0, function* () {
                state.visibilityCalls.push(options);
                return { status: 'linked' };
            }),
            editDefaultBannedRightsMode: (chatId, mode) => __awaiter(this, void 0, void 0, function* () {
                state.modeCalls.push({ chatId, mode });
                state.order.push('mode');
            }),
            reloadCommunity: () => __awaiter(this, void 0, void 0, function* () { }),
            getPeerLinkRequests: () => __awaiter(this, void 0, void 0, function* () {
                return ({
                    requests: [request()],
                    total_count: 1,
                    next_offset: ''
                });
            }),
            togglePeerLinkRequestApproval: (options) => __awaiter(this, void 0, void 0, function* () {
                state.singleRequestCalls.push(options);
            }),
            toggleAllPeerLinkRequestApproval: (_chatId, reject) => __awaiter(this, void 0, void 0, function* () {
                state.bulkRequestCalls.push({ reject });
            })
        },
        appChatsManager: {
            getChat: (chatId) => __awaiter(this, void 0, void 0, function* () { return chatId === communityId ? community() : candidateChannel(); }),
            editTitle: (chatId, title) => __awaiter(this, void 0, void 0, function* () {
                state.editTitleCalls.push({ chatId, title });
            }),
            editAbout: (chatId, about) => __awaiter(this, void 0, void 0, function* () {
                state.editAboutCalls.push({ chatId, about });
            }),
            editPhoto: (chatId, upload) => __awaiter(this, void 0, void 0, function* () {
                state.avatarCalls.push({ chatId, hasFile: !!upload.file });
                state.order.push('avatar');
            }),
            delete: () => __awaiter(this, void 0, void 0, function* () { state.deleteCalls++; })
        },
        appProfileManager: {
            getChatFull: () => __awaiter(this, void 0, void 0, function* () { return full(); })
        }
    };
    return managers;
}
function createNavigation(state) {
    return {
        openCreateCommunity: () => { state.opened.push('create'); },
        openCommunityChatSettings: () => { state.opened.push('settings'); },
        openEditCommunity: () => {
            state.opened.push('edit');
            state.order.push('edit');
        },
        openAddChatToCommunity: () => { state.opened.push('add-chat'); },
        openNewGroup: (options) => __awaiter(this, void 0, void 0, function* () {
            state.opened.push('new-group');
            yield options.onCreate(205);
        }),
        openNewChannel: (options) => __awaiter(this, void 0, void 0, function* () {
            state.opened.push('new-channel');
            yield options.onCreate(206);
        }),
        closeTo: () => __awaiter(this, void 0, void 0, function* () { return false; }),
        openAdministrators: () => { state.opened.push('administrators'); },
        openRemovedUsers: () => { state.opened.push('removed'); },
        openPendingRequests: () => { state.opened.push('pending'); },
        openLinkedChat: () => { state.opened.push('linked'); },
        removeLinkedChat: () => __awaiter(this, void 0, void 0, function* () { return true; })
    };
}
function createTab(host, managers, state) {
    const header = document.createElement('div');
    const content = document.createElement('div');
    const scrollable = document.createElement('div');
    scrollable.append(content);
    host.append(header, scrollable);
    const middleware = getMiddleware();
    return {
        header,
        close: () => {
            state.closed++;
            return true;
        },
        setConfirmationGuard: () => { },
        container: host,
        content,
        title: document.createElement('div'),
        scrollable: { container: scrollable },
        middleware: middleware.get(),
        slider: {
            removeTabFromHistory: () => { }
        },
        managers: managers
    };
}
export function mountCommunityManagementE2E(kind) {
    const host = document.createElement('div');
    host.className = 'community-management-e2e-host';
    const target = document.createElement('div');
    host.append(target);
    document.body.append(host);
    let mount;
    const state = {
        kind,
        createCalls: 0,
        avatarCalls: [],
        order: [],
        notifications: [],
        editTitleCalls: [],
        editAboutCalls: [],
        deleteCalls: 0,
        modeCalls: [],
        visibilityCalls: [],
        singleRequestCalls: [],
        bulkRequestCalls: [],
        confirmAllCalls: [],
        opened: [],
        closed: 0,
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            host.remove();
            delete window.__communityManagementVueE2E;
        }
    };
    const managers = createManagers(state);
    const tab = createTab(host, managers, state);
    const navigation = createNavigation(state);
    const props = {
        tab,
        managers,
        navigation,
        notify: (key) => state.notifications.push(key),
        confirmAll: (reject, count) => __awaiter(this, void 0, void 0, function* () {
            state.confirmAllCalls.push({ reject, count });
            return true;
        }),
        openRequest: () => state.opened.push('request'),
        showUndo: ({ onCommit }) => onCommit(),
        payload: { peerId: sourcePeerId }
    };
    props.peersAdapter = {
        getPeer: (nextPeerId) => {
            if(nextPeerId === sourcePeerId || nextPeerId === linkedPeerId || nextPeerId === 202..toPeerId(true) || nextPeerId === 207..toPeerId(true))
                return Object.assign(Object.assign({}, candidateChannel()), { id: Math.abs(nextPeerId) });
            if(nextPeerId === 204..toPeerId(false))
                return candidateBot();
            if(nextPeerId === 9..toPeerId(false))
                return requester();
        },
        subscribe: (_listener, lifecycle) => lifecycle.onDispose(() => { })
    };
    props.avatarEditorFactory = (onChange) => {
        const container = document.createElement('div');
        container.dataset.testid = 'community-create-avatar-control';
        container.addEventListener('click', () => {
            onChange({ file: () => Promise.resolve({ _: 'inputFile' }) });
        });
        return {
            container,
            clear() {
                state.avatarCleared = true;
            }
        };
    };
    props.confirmDelete = () => Promise.resolve(true);
    let component;
    switch (kind) {
        case 'add-group':
            component = AddGroupToCommunityTab;
            break;
        case 'create':
            component = CreateCommunityTab;
            break;
        case 'settings':
            component = CommunityChatSettingsTab;
            props.payload = {
                communityId,
                peerId: sourcePeerId,
                mode: 'settings',
                initialVisibility: 'visible'
            };
            break;
        case 'edit': {
            component = EditCommunityTab;
            props.payload = { communityId };
            props.initialSnapshot = { community: community(), full: full() };
            break;
        }
        case 'add-chat':
            component = AddChatToCommunityTab;
            props.payload = { communityId };
            break;
        case 'pending':
            component = CommunityPendingRequestsTab;
            props.payload = { communityId };
            props.initialCommunity = Object.assign(Object.assign({}, community()), {
                default_banned_rights: {
                    _: 'chatBannedRights',
                    pFlags: { manage_linked_peers: true }
                }
            });
            props.initialState = {
                loaded: true,
                totalCount: 2,
                requests: [request(), request(207, false)],
                nextOffset: ''
            };
            break;
    }
    mount = mountVue({ component, target, props: props });
    window.__communityManagementVueE2E = state;
    return state;
}
