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
import { patchE2eBackend } from '@/vue/settings/e2eBackendPatch';
let restoreBackend;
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
function patchServices(state) {
    restoreBackend?.();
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
    restoreBackend = patchE2eBackend({
        chats: {
            getChat: async() => createChat(),
            isBroadcast: async() => true,
            hideChatJoinRequest: async(_chatId, peerId, approved) => {
                state.approved.push([peerId, approved]);
            },
            editTitle: async(_chatId, value) => state.chatTitleCalls.push(value),
            editAbout: async(_chatId, value) => state.chatAboutCalls.push(value),
            toggleForum: async() => {},
            toggleAutotranslation: async() => {},
            toggleSignatures: async() => {},
            togglePreHistoryHidden: async() => {},
            getExportedChatInvites: async({ revoked: isRevoked }) => ({
                _: 'messages.exportedChatInvites',
                count: isRevoked ? 1 : 2,
                invites: isRevoked ? [revoked] : [first, second],
                users: []
            }),
            getAdminsWithInvites: async() => ({ _: 'messages.chatAdminsWithInvites', admins: [], users: [] }),
            getChatInviteImporters: async() => ({
                _: 'messages.chatInviteImporters',
                count: 1,
                importers: [inviteImporter],
                users: [user]
            }),
            exportChatInvite: async({ title }) => {
                state.createCalls++;
                state.exported = createInvite('https://t.me/+created', title || 'Created');
                return state.exported;
            },
            editExportedChatInvite: async({ revoked: isRevoked }) => {
                if (isRevoked) {
                    state.revokeCalls++;
                    state.edited = { ...first, pFlags: { revoked: true } };
                    return { _: 'messages.exportedChatInvite', invite: state.edited, users: [] };
                }
                state.editCalls++;
                state.edited = { ...first, title: 'Edited' };
                return { _: 'messages.exportedChatInvite', invite: state.edited, users: [] };
            },
            deleteExportedChatInvite: async() => {
                state.deleteCalls++;
            },
            deleteRevokedExportedChatInvites: async() => {
                state.deleteAllCalls++;
            }
        },
        profile: {
            getChatFull: async() => createFull()
        }
    });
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
            restoreBackend?.();
            restoreBackend = undefined;
            resetMount();
        }
    };
    const elements = createTabHost('invite-links-family-e2e-host');
    patchServices(state);
    const tab = tabBase(state, elements);
    const payload = { chatId: 77 };
    mount = mountVue({
        component: ChatInviteLinksTab,
        target: elements.target,
        props: {
            tab,
            payload,
            navigation: {
                openInvite: async() => state.detailCalls++,
                openEditor: async() => state.editCalls++,
                createInvite: async() => state.createCalls++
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
    patchServices(state);
    const tab = tabBase(state, elements);
    const payload = {
        chatId: 77,
        chatInvite: createInvite('https://t.me/+requests', 'Requests', { requested: 1 }),
        actions: {
            editLink: async() => {
                state.editCalls++;
            },
            shareLink: async() => {
                state.detailCalls++;
            }
        }
    };
    mount = mountVue({
        component: ChatInviteLinkTab,
        target: elements.target,
        props: {
            tab,
            payload,
            navigation: { openPeer: async() => state.peerCalls++ }
        }
    });
    return state;
}
export function mountEditChatInviteLinkE2E() {
    resetMount();
    const state = window.__inviteLinksEditChatVueE2E;
    const elements = createTabHost('edit-chat-invite-link-e2e-host');
    patchServices(state);
    const tab = tabBase(state, elements);
    const payload = { chatId: 77 };
    mount = mountVue({
        component: EditChatInviteLinkTab,
        target: elements.target,
        props: {
            tab,
            payload,
            onFinish: async(invite) => {
                state.exported = invite;
            }
        }
    });
    return state;
}
export function mountEditChatE2E() {
    resetMount();
    const state = window.__inviteLinksEditChatVueE2E;
    const elements = createTabHost('edit-chat-e2e-host');
    patchServices(state);
    const tab = tabBase(state, elements);
    const payload = { chatId: 77 };
    mount = mountVue({
        component: EditChatTab,
        target: elements.target,
        props: {
            tab,
            payload,
            navigation: {
                openInviteLinks: async() => state.openInviteLinksCalls++
            }
        }
    });
    return state;
}
