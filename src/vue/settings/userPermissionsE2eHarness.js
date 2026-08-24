var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { mountVue } from '@/vue';
import UserPermissionsTab from '@components/vueTabs/UserPermissionsTab.vue';
import { getMiddleware } from '@helpers/middleware';
function makeUser() {
    return {
        _: 'user',
        id: 20,
        pFlags: {},
        first_name: 'Preview',
        last_name: 'Member',
        username: 'preview_member'
    };
}
function makeChat() {
    return {
        _: 'channel',
        id: 10,
        access_hash: 1,
        title: 'Preview group',
        date: 1,
        pFlags: { megagroup: true },
        default_banned_rights: {
            _: 'chatBannedRights',
            until_date: 0,
            pFlags: {}
        }
    };
}
function makeCommunity() {
    return {
        _: 'community',
        id: 11,
        access_hash: 1,
        title: 'Preview community',
        date: 1,
        pFlags: { creator: true },
        admin_rights: {
            _: 'chatAdminRights',
            pFlags: {
                change_info: true,
                manage_linked_peers: true,
                ban_users: true,
                add_admins: true
            }
        }
    };
}
function makeBannedParticipant() {
    return {
        _: 'channelParticipantBanned',
        pFlags: {},
        peer: {
            _: 'peerUser',
            user_id: 20
        },
        date: 1,
        banned_rights: {
            _: 'chatBannedRights',
            until_date: 0,
            pFlags: {}
        },
        kicked_by: 1..toPeerId(false)
    };
}
function makeAdminParticipant() {
    return {
        _: 'channelParticipantAdmin',
        pFlags: { can_edit: true },
        user_id: 20,
        promoted_by: 1,
        date: 1,
        rank: 'Preview admin',
        admin_rights: {
            _: 'chatAdminRights',
            pFlags: {
                change_info: true,
                manage_linked_peers: true,
                ban_users: true,
                add_admins: true,
                other: true
            }
        }
    };
}
function makeManagers(mode, state) {
    const chat = mode === 'chat' ? makeChat() : makeCommunity();
    const participant = mode === 'chat' ? makeBannedParticipant() : makeAdminParticipant();
    return {
        appChatsManager: {
            getChat: () => __awaiter(this, void 0, void 0, function* () { return chat; }),
            isChannel: () => __awaiter(this, void 0, void 0, function* () { return mode === 'chat'; }),
            editAdmin: (_chatId, _participant, rights) => __awaiter(this, void 0, void 0, function* () {
                state.communityAdminRights = rights;
                return participant;
            }),
            editBanned: (_chatId, _participant, rights) => __awaiter(this, void 0, void 0, function* () {
                state.chatRestrictionRights = rights;
            }),
            clearChannelParticipantBannedRights: () => __awaiter(this, void 0, void 0, function* () { return undefined; }),
            kickFromChat: () => __awaiter(this, void 0, void 0, function* () { return undefined; }),
            toggleJoinRequest: () => __awaiter(this, void 0, void 0, function* () { return undefined; })
        },
        appCommunitiesManager: {
            reloadCommunity: () => __awaiter(this, void 0, void 0, function* () { return undefined; })
        },
        appUsersManager: {
            getUser: () => __awaiter(this, void 0, void 0, function* () { return makeUser(); })
        },
        appPeersManager: {
            isAnyGroup: () => __awaiter(this, void 0, void 0, function* () { return false; })
        },
        appProfileManager: {
            getChannelFull: () => __awaiter(this, void 0, void 0, function* () { return ({ guard_bot_id: undefined }); })
        },
        appMessagesManager: {
            addBotToChat: () => __awaiter(this, void 0, void 0, function* () { return undefined; }),
            startBot: () => __awaiter(this, void 0, void 0, function* () { return undefined; })
        }
    };
}
function makeTab(host, close) {
    const middlewareHelper = getMiddleware();
    const tab = {
        header: document.createElement('div'),
        title: document.createElement('div'),
        container: host,
        content: host,
        middleware: middlewareHelper.get(),
        slider: {},
        close: () => {
            close();
            return true;
        },
        setConfirmationGuard: () => { },
        managers: {}
    };
    return {
        tab,
        destroy: () => middlewareHelper.destroy()
    };
}
function mountMode(root, mode, state) {
    const host = document.createElement('div');
    host.className = `user-permissions-e2e-${mode}`;
    const header = document.createElement('div');
    header.className = 'user-permissions-e2e-header';
    const target = document.createElement('div');
    host.append(header, target);
    root.append(host);
    const tabResult = makeTab(host, () => {
        if (mode === 'chat')
            state.chatCloseCalls++;
        else
            state.communityCloseCalls++;
    });
    const tab = tabResult.tab;
    tab.header = header;
    const payload = mode === 'chat' ? {
        participant: makeBannedParticipant(),
        chatId: 10,
        userId: 20
    } : {
        communityId: 11,
        participantId: 20..toPeerId(false),
        participant: makeAdminParticipant(),
        editingAdmin: true
    };
    let mount;
    mount = mountVue({
        component: UserPermissionsTab,
        target,
        props: {
            tab,
            payload,
            managers: makeManagers(mode, state),
            myId: 1..toPeerId(false),
            actions: {
                confirm: () => __awaiter(this, void 0, void 0, function* () { return undefined; }),
                limit: (callback) => __awaiter(this, void 0, void 0, function* () { return callback(); }),
                onError: (error) => state.errors.push(String(error))
            }
        }
    });
    return () => {
        mount === null || mount === void 0 ? void 0 : mount.unmount();
        mount = undefined;
        tabResult.destroy();
        host.remove();
    };
}
export function mountUserPermissionsE2E() {
    const root = document.createElement('div');
    root.className = 'user-permissions-e2e-root';
    document.body.append(root);
    const state = {
        chatCloseCalls: 0,
        communityCloseCalls: 0,
        errors: [],
        destroy: () => { }
    };
    const cleanupChat = mountMode(root, 'chat', state);
    const cleanupCommunity = mountMode(root, 'community', state);
    state.destroy = () => {
        cleanupChat();
        cleanupCommunity();
        root.remove();
        delete window.__userPermissionsVueE2E;
    };
    window.__userPermissionsVueE2E = state;
    return state;
}
