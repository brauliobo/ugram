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
import ChatMembersTab from '@components/vueTabs/ChatMembersTab.vue';
function createParticipant(userId) {
    return {
        _: 'channelParticipant',
        user_id: userId,
        date: 1700000000,
        flags: 0
    };
}
function createSelectorFactory(state) {
    return (options) => {
        const scrollableContainer = document.createElement('div');
        scrollableContainer.className = 'selector-scrollable';
        const list = document.createElement('div');
        list.className = 'chatlist';
        scrollableContainer.append(list);
        options.appendTo.append(scrollableContainer);
        const participants = new Map();
        const selector = {
            scrollable: {
                container: scrollableContainer,
                append(...elements) {
                    const lastElement = scrollableContainer.lastElementChild;
                    scrollableContainer.append(...elements);
                    if (elements[1] === lastElement) {
                        scrollableContainer.append(lastElement);
                    }
                }
            },
            participants,
            destroy() {
                state.selectorDestroyed++;
            }
        };
        const loadPromise = Promise.resolve().then(() => __awaiter(this, void 0, void 0, function* () {
            const result = yield options.managers.appProfileManager.getParticipants({
                id: options.peerId.toChatId(),
                limit: 50,
                offset: 0,
                filter: { _: 'channelParticipantsSearch', q: '' }
            });
            state.participantLoads++;
            result.participants.forEach((participant) => {
                const peerId = participant.user_id.toPeerId(false);
                participants.set(peerId, participant);
                const row = document.createElement('div');
                row.className = 'chatlist-chat row';
                row.dataset.peerId = String(peerId);
                row.textContent = `Participant ${String(peerId.toUserId())}`;
                list.append(row);
            });
        }));
        return { selector, loadPromise };
    };
}
function createContextMenuFactory(state) {
    return () => {
        state.contextMenuCreated++;
        return {
            element: undefined,
            open: () => false,
            destroy: () => {
                state.contextMenuDestroyed++;
            }
        };
    };
}
export function mountChatMembersE2E() {
    const host = document.createElement('div');
    host.className = 'chat-members-e2e-host';
    document.body.append(host);
    const target = document.createElement('div');
    const content = document.createElement('div');
    const title = document.createElement('div');
    host.append(target, content, title);
    const middleware = getMiddleware();
    let mount;
    const state = {
        participantLoads: 0,
        openedAddPeerIds: [],
        hiddenToggles: [],
        contextMenuCreated: 0,
        contextMenuDestroyed: 0,
        selectorDestroyed: 0,
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middleware.destroy();
            host.remove();
            delete window.__chatMembersVueE2E;
        }
    };
    const chat = {
        _: 'chat',
        id: 42,
        title: 'Members',
        participants_count: 250,
        pFlags: { creator: true }
    };
    const managers = {
        appChatsManager: {
            getChat: () => __awaiter(this, void 0, void 0, function* () { return chat; }),
            isBroadcast: () => __awaiter(this, void 0, void 0, function* () { return false; }),
            toggleParticipantsHidden: (_chatId, enabled) => __awaiter(this, void 0, void 0, function* () {
                state.hiddenToggles.push(enabled);
            })
        },
        appProfileManager: {
            getChannelFull: () => __awaiter(this, void 0, void 0, function* () {
                return ({
                    _: 'channelFull',
                    pFlags: { participants_hidden: false }
                });
            })
        },
        getAppConfig: () => __awaiter(this, void 0, void 0, function* () { return ({ hidden_members_group_size_min: 200 }); })
    };
    const selectorManagers = {
        appProfileManager: {
            getParticipants: () => __awaiter(this, void 0, void 0, function* () {
                return ({
                    _: 'channels.channelParticipants',
                    count: 1,
                    participants: [createParticipant(7)],
                    users: []
                });
            })
        }
    };
    const tab = {
        header: document.createElement('div'),
        close: () => true,
        setConfirmationGuard: () => { },
        container: host,
        content,
        title,
        slider: {},
        middleware: middleware.get()
    };
    mount = mountVue({
        component: ChatMembersTab,
        target,
        props: {
            tab,
            chatId: 42,
            managers,
            selectorManagers,
            selectorFactory: createSelectorFactory(state),
            contextMenuFactory: createContextMenuFactory(state),
            openAddMembers: (peerId) => {
                state.openedAddPeerIds.push(Number(peerId.toChatId()));
            },
            handleChannelsTooMuch: (getPromise) => getPromise()
        }
    });
    window.__chatMembersVueE2E = state;
    return state;
}
