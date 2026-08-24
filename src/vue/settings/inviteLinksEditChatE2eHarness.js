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
import { getMiddleware } from '@helpers/middleware';
import { mountVue } from '@/vue';
import ChatInviteLinkTab from '@components/vueTabs/ChatInviteLinkTab.vue';
import ChatInviteLinksTab from '@components/vueTabs/ChatInviteLinksTab.vue';
import EditChatInviteLinkTab from '@components/vueTabs/EditChatInviteLinkTab.vue';
import EditChatTab from '@components/vueTabs/EditChatTab.vue';
let mount;
let host;
function resetMount() {
    mount === null || mount === void 0 ? void 0 : mount.unmount();
    mount = undefined;
    host === null || host === void 0 ? void 0 : host.remove();
    host = undefined;
}
function createTabHost(className) {
    resetMount();
    host = document.createElement('div');
    host.className = className;
    const target = document.createElement('div');
    const header = document.createElement('div');
    const content = document.createElement('div');
    const title = document.createElement('div');
    host.append(target, header, content, title);
    document.body.append(host);
    const middleware = getMiddleware();
    return { target, header, content, title, middleware };
}
function tabBase(state, elements) {
    return {
        header: elements.header,
        close: () => {
            state.closed++;
            return true;
        },
        setConfirmationGuard: () => { },
        container: host,
        content: elements.content,
        title: elements.title,
        scrollable: { container: elements.content },
        managers: {},
        middleware: elements.middleware,
        slider: {}
    };
}
function createInvite(link, title, extra = {}) {
    return Object.assign({ _: 'chatInviteExported', link,
        title, admin_id: 10, date: 100, start_date: 100, usage: 0, usage_limit: 0, requested: 0, pFlags: {} }, extra);
}
function createChat() {
    return {
        _: 'channel',
        id: 77,
        title: 'Preview channel',
        usernames: [{ username: 'preview', pFlags: { active: true } }],
        pFlags: { broadcast: true, creator: true },
        admin_rights: { _: 'chatAdminRights', pFlags: { invite_users: true, change_info: true } }
    };
}
function createFull() {
    return {
        _: 'channelFull',
        id: 77,
        about: 'Preview about',
        pFlags: {},
        exported_invite: createInvite('https://t.me/+primary', 'Primary')
    };
}
function createManagers(state) {
    const first = createInvite('https://t.me/+first', 'First link');
    const second = createInvite('https://t.me/+second', 'Second link');
    const revoked = createInvite('https://t.me/+revoked', 'Revoked link', { pFlags: { revoked: true } });
    const inviteImporter = {
        _: 'chatInviteImporter',
        user_id: 42,
        date: 120,
        pFlags: { requested: true }
    };
    const user = {
        _: 'user',
        id: 42,
        first_name: 'Ada',
        username: 'ada',
        pFlags: {}
    };
    const managers = {
        appChatsManager: {
            getChat: () => __awaiter(this, void 0, void 0, function* () { return createChat(); }),
            isBroadcast: () => __awaiter(this, void 0, void 0, function* () { return true; }),
            hideChatJoinRequest: (_chatId, peerId, approved) => __awaiter(this, void 0, void 0, function* () {
                state.approved.push([peerId, approved]);
            }),
            editTitle: (_chatId, value) => __awaiter(this, void 0, void 0, function* () { return state.chatTitleCalls.push(value); }),
            editAbout: (_chatId, value) => __awaiter(this, void 0, void 0, function* () { return state.chatAboutCalls.push(value); }),
            toggleForum: () => __awaiter(this, void 0, void 0, function* () { }),
            toggleAutotranslation: () => __awaiter(this, void 0, void 0, function* () { }),
            toggleSignatures: () => __awaiter(this, void 0, void 0, function* () { }),
            togglePreHistoryHidden: () => __awaiter(this, void 0, void 0, function* () { })
        },
        appProfileManager: {
            getChatFull: () => __awaiter(this, void 0, void 0, function* () { return createFull(); })
        },
        appChatInvitesManager: {
            getExportedChatInvites: (_a) => __awaiter(this, [_a], void 0, function* ({ revoked: isRevoked }) {
                return ({
                    _: 'messages.exportedChatInvites',
                    count: isRevoked ? 1 : 2,
                    invites: isRevoked ? [revoked] : [first, second],
                    users: []
                });
            }),
            getAdminsWithInvites: () => __awaiter(this, void 0, void 0, function* () { return ({ _: 'messages.chatAdminsWithInvites', admins: [], users: [] }); }),
            getChatInviteImporters: () => __awaiter(this, void 0, void 0, function* () {
                return ({
                    _: 'messages.chatInviteImporters',
                    count: 1,
                    importers: [inviteImporter],
                    users: [user]
                });
            }),
            exportChatInvite: (_a) => __awaiter(this, [_a], void 0, function* ({ title }) {
                state.createCalls++;
                state.exported = createInvite('https://t.me/+created', title || 'Created');
                return state.exported;
            }),
            editExportedChatInvite: (_a) => __awaiter(this, [_a], void 0, function* ({ revoked: isRevoked }) {
                if (isRevoked) {
                    state.revokeCalls++;
                    state.edited = Object.assign(Object.assign({}, first), { pFlags: { revoked: true } });
                    return { _: 'messages.exportedChatInvite', invite: state.edited, users: [] };
                }
                state.editCalls++;
                state.edited = Object.assign(Object.assign({}, first), { title: 'Edited' });
                return { _: 'messages.exportedChatInvite', invite: state.edited, users: [] };
            }),
            deleteExportedChatInvite: () => __awaiter(this, void 0, void 0, function* () {
                state.deleteCalls++;
            }),
            deleteRevokedExportedChatInvites: () => __awaiter(this, void 0, void 0, function* () {
                state.deleteAllCalls++;
            })
        }
    };
    return managers;
}
export function mountInviteLinksFamilyE2E() {
    resetMount();
    const state = {
        createCalls: 0,
        editCalls: 0,
        revokeCalls: 0,
        deleteCalls: 0,
        deleteAllCalls: 0,
        detailCalls: 0,
        peerCalls: 0,
        approved: [],
        chatTitleCalls: [],
        chatAboutCalls: [],
        openInviteLinksCalls: 0,
        closed: 0,
        destroy: () => {
            resetMount();
        }
    };
    const elements = createTabHost('invite-links-family-e2e-host');
    const managers = createManagers(state);
    const tab = tabBase(state, elements);
    const payload = { chatId: 77 };
    mount = mountVue({
        component: ChatInviteLinksTab,
        target: elements.target,
        props: {
            tab,
            payload,
            managers: {
                appChatsManager: managers.appChatsManager,
                appProfileManager: managers.appProfileManager,
                appChatInvitesManager: managers.appChatInvitesManager
            },
            navigation: {
                openInvite: () => __awaiter(this, void 0, void 0, function* () { return state.detailCalls++; }),
                openEditor: () => __awaiter(this, void 0, void 0, function* () { return state.editCalls++; }),
                createInvite: () => __awaiter(this, void 0, void 0, function* () { return state.createCalls++; })
            }
        }
    });
    window.__inviteLinksEditChatVueE2E = state;
    return state;
}
export function mountChatInviteLinkE2E() {
    resetMount();
    const state = window.__inviteLinksEditChatVueE2E;
    const elements = createTabHost('chat-invite-link-e2e-host');
    const managers = createManagers(state);
    const tab = tabBase(state, elements);
    const payload = {
        chatId: 77,
        chatInvite: createInvite('https://t.me/+requests', 'Requests', { requested: 1 }),
        actions: {
            editLink: () => __awaiter(this, void 0, void 0, function* () {
                state.editCalls++;
            }),
            shareLink: () => __awaiter(this, void 0, void 0, function* () {
                state.detailCalls++;
            })
        }
    };
    mount = mountVue({
        component: ChatInviteLinkTab,
        target: elements.target,
        props: {
            tab,
            payload,
            managers: {
                appChatsManager: managers.appChatsManager,
                appChatInvitesManager: managers.appChatInvitesManager
            },
            navigation: { openPeer: () => __awaiter(this, void 0, void 0, function* () { return state.peerCalls++; }) }
        }
    });
    return state;
}
export function mountEditChatInviteLinkE2E() {
    resetMount();
    const state = window.__inviteLinksEditChatVueE2E;
    const elements = createTabHost('edit-chat-invite-link-e2e-host');
    const managers = createManagers(state);
    const tab = tabBase(state, elements);
    const payload = { chatId: 77 };
    mount = mountVue({
        component: EditChatInviteLinkTab,
        target: elements.target,
        props: {
            tab,
            payload,
            managers: {
                appChatsManager: managers.appChatsManager,
                appChatInvitesManager: managers.appChatInvitesManager
            },
            onFinish: (invite) => __awaiter(this, void 0, void 0, function* () {
                state.exported = invite;
            })
        }
    });
    return state;
}
export function mountEditChatE2E() {
    resetMount();
    const state = window.__inviteLinksEditChatVueE2E;
    const elements = createTabHost('edit-chat-e2e-host');
    const managers = createManagers(state);
    const tab = tabBase(state, elements);
    const payload = { chatId: 77 };
    mount = mountVue({
        component: EditChatTab,
        target: elements.target,
        props: {
            tab,
            payload,
            managers: {
                appChatsManager: managers.appChatsManager,
                appProfileManager: managers.appProfileManager
            },
            navigation: {
                openInviteLinks: () => __awaiter(this, void 0, void 0, function* () { return state.openInviteLinksCalls++; })
            }
        }
    });
    return state;
}
