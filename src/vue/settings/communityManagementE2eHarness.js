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
import { patchE2eBackend } from '@/vue/settings/e2eBackendPatch';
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
function patchServices(state) {
    return patchE2eBackend({
        communities: {
            getJoinedCommunities: async() => [community()],
            createCommunity: async() => {
                state.createCalls++;
                state.order.push('create');
                return 300;
            },
            getChatsToAdd: async() => [candidateChannel()],
            getBotsToAdd: async() => [candidateBot()],
            canManageLinkedPeers: async() => true,
            getPeersLimit: async() => 100,
            togglePeerLink: async(options) => {
                state.visibilityCalls.push(options);
                return { status: 'linked' };
            },
            editDefaultBannedRightsMode: async(chatId, mode) => {
                state.modeCalls.push({ chatId, mode });
                state.order.push('mode');
            },
            reloadCommunity: async() => {},
            getPeerLinkRequests: async() => ({
                items: [request()],
                total: 1,
                nextCursor: undefined
            }),
            togglePeerLinkRequestApproval: async(options) => {
                state.singleRequestCalls.push(options);
            },
            toggleAllPeerLinkRequestApproval: async(_chatId, reject) => {
                state.bulkRequestCalls.push({ reject });
            }
        },
        chats: {
            getChat: async(chatId) => chatId === communityId ? community() : candidateChannel(),
            editTitle: async(chatId, title) => {
                state.editTitleCalls.push({ chatId, title });
            },
            editAbout: async(chatId, about) => {
                state.editAboutCalls.push({ chatId, about });
            },
            editPhoto: async(chatId, upload) => {
                state.avatarCalls.push({ chatId, hasFile: !!upload.file });
                state.order.push('avatar');
            },
            delete: async() => { state.deleteCalls++; }
        },
        profile: {
            getChatFull: async() => full()
        }
    });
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
function createTab(host, state) {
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
        }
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
            restoreBackend();
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            host.remove();
            delete window.__communityManagementVueE2E;
        }
    };
    const restoreBackend = patchServices(state);
    const tab = createTab(host, state);
    const navigation = createNavigation(state);
    const props = {
        tab,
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
                nextCursor: undefined
            };
            break;
    }
    mount = mountVue({ component, target, props: props });
    window.__communityManagementVueE2E = state;
    return state;
}
