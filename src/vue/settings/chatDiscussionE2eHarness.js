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
import ChatDiscussionTab from '@components/vueTabs/ChatDiscussionTab.vue';
import { patchE2eBackend } from '@/vue/settings/e2eBackendPatch';
function discussionChannel(id, title, broadcast = false, username) {
    return {
        _: 'channel',
        id: id,
        access_hash: 1,
        title,
        username,
        pFlags: { broadcast },
        admin_rights: {
            _: 'chatAdminRights',
            pFlags: { change_info: true }
        }
    };
}
function fullChat(id, linkedChatId) {
    return {
        _: 'channelFull',
        id: id,
        pFlags: { hidden_prehistory: false },
        linked_chat_id: linkedChatId
    };
}
function createEventSource() {
    const listeners = new Map();
    return {
        addEventListener(name, listener) {
            listeners.set(name, listener);
        },
        removeEventListener(name, listener) {
            if (listeners.get(name) === listener)
                listeners.delete(name);
        },
        dispatch(name, value) {
            var _a;
            (_a = listeners.get(name)) === null || _a === void 0 ? void 0 : _a(value);
        }
    };
}
export function mountChatDiscussionE2E() {
    const middleware = getMiddleware();
    const eventSource = createEventSource();
    const host = document.createElement('div');
    host.className = 'chat-discussion-e2e-host';
    const target = document.createElement('div');
    host.append(target);
    document.body.append(host);
    const chats = new Map([
        [100, discussionChannel(100, 'News', true, 'news')],
        [201, discussionChannel(201, 'Discussion')],
        [202, discussionChannel(202, 'Topics')],
        [203, discussionChannel(203, 'Created Discussion')]
    ]);
    let linkedChatId;
    let failLink = false;
    let mount;
    const state = {
        linkCalls: [],
        unlinkCalls: [],
        openedPeerIds: [],
        linkConfirmations: 0,
        unlinkConfirmations: 0,
        forbiddenAttempts: 0,
        removedFromHistory: 0,
        closed: 0,
        destroy() {
            restoreBackend();
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middleware.destroy();
            host.remove();
            delete window.__chatDiscussionVueE2E;
        },
        setLinkFailure(value) {
            failLink = value;
        }
    };
    const restoreBackend = patchE2eBackend({
        chats: {
            getChat: async(chatId) => chats.get(chatId),
            getGroupsForDiscussion: async() => [chats.get(201), chats.get(202)],
            isBroadcast: async(chatId) => chatId === 100,
            isForum: async(chatId) => chatId === 202,
            isPublic: async(chatId) => chatId === 100,
            setDiscussionGroup: async(chatId, groupId) => {
                if (groupId) {
                    state.linkCalls.push(Number(groupId));
                    if (failLink)
                        throw new Error('preview link failed');
                    linkedChatId = groupId;
                }
                else {
                    state.unlinkCalls.push(Number(chatId));
                    linkedChatId = undefined;
                }
            }
        },
        profile: {
            getChatFull: async(chatId) => fullChat(Number(chatId), linkedChatId ? Number(linkedChatId) : undefined),
            getChannelFull: async(chatId) => fullChat(Number(chatId), linkedChatId ? Number(linkedChatId) : undefined)
        }
    });
    const tab = {
        header: document.createElement('div'),
        title: document.createElement('div'),
        container: host,
        content: target,
        middleware: middleware.get(),
        close: () => {
            state.closed++;
            return true;
        },
        setConfirmationGuard: () => { }
    };
    mount = mountVue({
        component: ChatDiscussionTab,
        target,
        props: {
            tab,
            payload: { chatId: 100 },
            eventSource,
            showAvatars: false,
            animationLoader: () => __awaiter(this, void 0, void 0, function* () { return undefined; }),
            navigation: {
                openPeer: (peerId) => __awaiter(this, void 0, void 0, function* () {
                    state.openedPeerIds.push(Number(peerId.toChatId()));
                })
            },
            handleChannelsTooMuch: (getPromise) => __awaiter(this, void 0, void 0, function* () { return getPromise(); }),
            confirmLink: () => __awaiter(this, void 0, void 0, function* () {
                state.linkConfirmations++;
                return true;
            }),
            confirmUnlink: () => __awaiter(this, void 0, void 0, function* () {
                state.unlinkConfirmations++;
                return true;
            }),
            createGroup: (_a) => __awaiter(this, [_a], void 0, function* ({ title, onCreated }) {
                state.createdTitle = title;
                state.createdGroupId = 203;
                yield onCreated(203);
            }),
            removeFromHistory: () => {
                state.removedFromHistory++;
            },
            onError: () => { }
        }
    });
    window.__chatDiscussionVueE2E = state;
    return state;
}
