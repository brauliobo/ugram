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
import ListenerSetter from '@helpers/listenerSetter';
import { mountVue } from '@/vue';
import ChatTypeTab from '@components/vueTabs/ChatTypeTab.vue';
function createChat() {
    return {
        _: 'channel',
        id: 11,
        access_hash: 1,
        title: 'News',
        photo: { _: 'chatPhotoEmpty' },
        date: 1,
        version: 1,
        pFlags: {},
        usernames: []
    };
}
function createFull() {
    return {
        _: 'channelFull',
        id: 11,
        about: '',
        read_inbox_max_id: 0,
        read_outbox_max_id: 0,
        unread_count: 0,
        exported_invite: {
            _: 'chatInviteExported',
            link: 'https://t.me/+private'
        },
        pFlags: {}
    };
}
export function mountChatTypeE2E() {
    const host = document.createElement('div');
    host.className = 'chat-type-e2e-host';
    const target = document.createElement('div');
    const header = document.createElement('div');
    const content = document.createElement('div');
    const title = document.createElement('div');
    const scrollable = { container: document.createElement('div') };
    const listenerSetter = new ListenerSetter();
    const middlewareHelper = getMiddleware();
    host.append(target, header, content, title);
    document.body.append(host);
    const state = {
        migrateCalls: 0,
        privateCalls: 0,
        joinRequestCalls: [],
        noForwardsCalls: [],
        closed: 0,
        destroy: () => {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            listenerSetter.removeAll();
            middlewareHelper.destroy();
            host.remove();
            delete window.__chatTypeVueE2E;
        }
    };
    const chatsManager = {
        getChat: () => __awaiter(this, void 0, void 0, function* () { return createChat(); }),
        isBroadcast: () => __awaiter(this, void 0, void 0, function* () { return true; }),
        migrateChat: () => __awaiter(this, void 0, void 0, function* () {
            state.migrateCalls++;
            return 11;
        }),
        makeChannelPrivate: () => __awaiter(this, void 0, void 0, function* () {
            state.privateCalls++;
        }),
        updateUsername: () => __awaiter(this, void 0, void 0, function* () { }),
        toggleJoinToSend: () => __awaiter(this, void 0, void 0, function* () { }),
        toggleJoinRequest: (_chatId, enabled) => __awaiter(this, void 0, void 0, function* () {
            state.joinRequestCalls.push(enabled);
        }),
        checkUsername: () => __awaiter(this, void 0, void 0, function* () { return true; })
    };
    const profileManager = {
        getChatInviteLink: () => __awaiter(this, void 0, void 0, function* () { return 'https://t.me/+new'; }),
        getCachedFullChat: () => __awaiter(this, void 0, void 0, function* () { return createFull(); }),
        toggleNoForwards: (_peerId, enabled) => __awaiter(this, void 0, void 0, function* () {
            state.noForwardsCalls.push(enabled);
        })
    };
    const managers = {
        appChatsManager: chatsManager,
        appProfileManager: profileManager,
        appUsersManager: { getUser: () => __awaiter(this, void 0, void 0, function* () { return undefined; }) }
    };
    const tab = {
        header,
        close: () => {
            state.closed++;
            return true;
        },
        setConfirmationGuard: () => { },
        container: host,
        content,
        title,
        scrollable,
        listenerSetter,
        middleware: middlewareHelper.get(),
        slider: {},
        managers: Object.assign(Object.assign({}, managers), { appUsernamesManager: {}, appPeersManager: {} })
    };
    let mount;
    mount = mountVue({
        component: ChatTypeTab,
        target,
        props: { tab, payload: { chatId: 11, chatFull: createFull() }, managers }
    });
    window.__chatTypeVueE2E = state;
    return state;
}
