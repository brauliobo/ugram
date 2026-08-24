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
import EventListenerBase from '@helpers/eventListenerBase';
import { mountVue } from '@/vue';
import ChatRequestsTab from '@components/vueTabs/ChatRequestsTab.vue';
function requestedUser(id, firstName, username) {
    return {
        _: 'user',
        id,
        access_hash: 1,
        first_name: firstName,
        username,
        pFlags: {}
    };
}
function requestedImporter(userId) {
    return {
        _: 'chatInviteImporter',
        user_id: userId,
        date: 1700000000 + userId,
        pFlags: { requested: true }
    };
}
export function mountChatRequestsE2E() {
    const host = document.createElement('div');
    host.className = 'chat-requests-e2e-host';
    document.body.append(host);
    const target = document.createElement('div');
    host.append(target);
    const middleware = getMiddleware();
    const eventListener = new EventListenerBase();
    let mount;
    const state = {
        loadQueries: [],
        approved: [],
        dismissed: [],
        openedPeerIds: [],
        finishChanges: [],
        dispatchClose: () => eventListener.dispatchEvent('close'),
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middleware.destroy();
            host.remove();
            delete window.__chatRequestsVueE2E;
        }
    };
    const managers = {
        appChatInvitesManager: {
            getChatInviteImporters: (_a) => __awaiter(this, [_a], void 0, function* ({ q }) {
                state.loadQueries.push(q || '');
                if (q) {
                    return {
                        _: 'messages.chatInviteImporters',
                        count: 1,
                        importers: [requestedImporter(102)],
                        users: [requestedUser(102, 'Grace Hopper', 'grace')]
                    };
                }
                return {
                    _: 'messages.chatInviteImporters',
                    count: 2,
                    importers: [requestedImporter(101), requestedImporter(102)],
                    users: [
                        requestedUser(101, 'Ada Lovelace', 'ada'),
                        requestedUser(102, 'Grace Hopper', 'grace')
                    ]
                };
            })
        },
        appChatsManager: {
            isBroadcast: () => __awaiter(this, void 0, void 0, function* () { return false; }),
            hideChatJoinRequest: (_chatId, userId, approved) => __awaiter(this, void 0, void 0, function* () {
                (approved ? state.approved : state.dismissed).push(Number(userId));
            })
        }
    };
    const tab = {
        header: document.createElement('div'),
        close: () => true,
        setConfirmationGuard: () => { },
        container: host,
        title: document.createElement('div'),
        middleware: middleware.get(),
        eventListener
    };
    eventListener.addEventListener('finish', (changedLength) => {
        state.finishChanges.push(changedLength);
    });
    mount = mountVue({
        component: ChatRequestsTab,
        target,
        props: {
            tab,
            chatId: 77,
            managers,
            navigation: {
                openPeer: (peerId) => {
                    state.openedPeerIds.push(Number(peerId));
                }
            }
        }
    });
    window.__chatRequestsVueE2E = state;
    return state;
}
