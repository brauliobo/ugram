var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ListenerSetter from '@helpers/listenerSetter';
import '@helpers/peerIdPolyfill';
const { createPopupMock, PopupDeleteMegagroupMessagesMock } = vi.hoisted(() => ({
    createPopupMock: vi.fn(),
    PopupDeleteMegagroupMessagesMock: class PopupDeleteMegagroupMessagesMock {
    }
}));
const rootScopeMock = vi.hoisted(() => ({ myId: 0 }));
vi.mock('@components/buttonMenu', () => {
    const render = ({ buttons }) => {
        const menu = document.createElement('div');
        buttons.forEach((button) => {
            var _a;
            const element = (_a = button.element) !== null && _a !== void 0 ? _a : document.createElement('button');
            button.element = element;
            if (button.className) {
                element.className = button.className;
            }
            if (button.textElement) {
                element.append(button.textElement);
            }
            menu.append(element);
        });
        return menu;
    };
    return {
        default: (options) => __awaiter(void 0, void 0, void 0, function* () { return render(options); }),
        ButtonMenuSync: render
    };
});
vi.mock('@components/buttonIcon', () => ({
    default: () => document.createElement('button')
}));
vi.mock('@components/peerTitle', () => ({
    default: class PeerTitle {
        constructor({ peerId }) {
            this.element = document.createElement('span');
            this.element.dataset.peerId = String(peerId);
        }
    }
}));
vi.mock('@components/popups', () => {
    var _a;
    return ({
        default: (_a = class PopupElement {
            },
            _a.createPopup = createPopupMock,
            _a)
    });
});
vi.mock('@components/popups/deleteMegagroupMessages', () => ({
    default: PopupDeleteMegagroupMessagesMock
}));
vi.mock('@components/popups/reactedList', () => ({
    default: class PopupReactedList {
    }
}));
vi.mock('@components/chat/reactions', () => ({ default: class ReactionsElement {
    } }));
vi.mock('@components/chat/reaction', () => ({ default: class ReactionElement {
    } }));
vi.mock('@helpers/date', () => ({ formatFullSentTime: (date) => String(date) }));
vi.mock('@lib/langPack', () => ({
    i18n: (key) => {
        const element = document.createElement('span');
        element.textContent = key;
        return element;
    }
}));
vi.mock('@lib/richTextProcessor/wrapEmojiText', () => ({ default: (value) => value }));
vi.mock('@components/popups/stickers', () => ({ default: vi.fn() }));
vi.mock('@helpers/dom/clickEvent', () => ({
    attachClickEvent: (element, callback) => {
        element.addEventListener('click', callback);
    }
}));
vi.mock('@helpers/dom/attachContextMenuListener', () => ({
    attachContextMenuListener: vi.fn()
}));
vi.mock('@helpers/contextMenuController', () => ({
    default: { close: vi.fn() }
}));
vi.mock('@environment/touchSupport', () => ({ default: false }));
vi.mock('@lib/rootScope', () => ({ default: rootScopeMock }));
import createReactionContextMenu from '@components/chat/reactionContextMenu';
import deleteParticipantReaction from '@components/chat/deleteParticipantReaction';
import PopupDeleteMegagroupMessages from '@components/popups/deleteMegagroupMessages';
import {mockBackend} from '@/tests/helpers/mockBackend';
const fire = { _: 'reactionEmoji', emoticon: '🔥' };
const chatPeerId = 100..toPeerId(true);
const selfPeerId = 200..toPeerId(false);
const otherPeerId = 201..toPeerId(false);
function peerReaction(userId, my = false) {
    return {
        _: 'messagePeerReaction',
        pFlags: my ? { my: true } : {},
        peer_id: { _: 'peerUser', user_id: userId },
        date: Number(userId),
        reaction: fire
    };
}
function createMessage(recentReactions) {
    return {
        _: 'message',
        pFlags: {},
        id: 10,
        mid: 10,
        peerId: chatPeerId,
        date: 1,
        message: '',
        reactions: {
            _: 'messageReactions',
            pFlags: { can_see_list: true },
            results: [{ _: 'reactionCount', reaction: fire, count: recentReactions.length }],
            recent_reactions: recentReactions
        }
    };
}
function createMenuHarness(message, getMessageReactionsList) {
    const reactionElement = document.createElement('reaction-element');
    reactionElement.reactionCount = { reaction: fire, count: 1 };
    document.body.append(reactionElement);
    const canDeleteParticipantReactions = vi.fn().mockResolvedValue(true);
    return {
        reactionElement,
        canDeleteParticipantReactions,
        args: {
            chat: {
                input: {},
                appImManager: {
                    setInnerPeer: vi.fn(),
                    getStackFromElement: vi.fn()
                }
            },
            managers: ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, reactions: {...__m.appReactionsManager}}); return __m; })({
                appMessagesManager: {
                    getMessageByPeer: vi.fn().mockResolvedValue(message)
                },
                appReactionsManager: {
                    getMessageReactionsList,
                    canDeleteParticipantReactions
                }
            }),
            reactionElement,
            reactionsElement: {
                getContext: () => ({ peerId: message.peerId, mid: message.mid, reactions: message.reactions })
            },
            middleware: (() => true),
            listenerSetter: new ListenerSetter()
        }
    };
}
describe('reaction context menu fallback', () => {
    beforeEach(() => {
        document.body.replaceChildren();
        rootScopeMock.myId = 999..toPeerId(false);
        vi.clearAllMocks();
    });
    it('uses compact recent reactions only when the full-list RPC rejects', () => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b;
        const message = createMessage([
            peerReaction(selfPeerId.toUserId(), true),
            peerReaction(otherPeerId.toUserId())
        ]);
        const getMessageReactionsList = vi.fn().mockRejectedValue(new Error('offline'));
        const { args } = createMenuHarness(message, getMessageReactionsList);
        const result = yield createReactionContextMenu(args);
        expect(getMessageReactionsList).toHaveBeenCalledOnce();
        expect(result.element.querySelectorAll('.reaction-context-menu-participant')).toHaveLength(2);
        expect(result.element.querySelectorAll('.reaction-context-menu-delete')).toHaveLength(1);
        const myRow = (_a = result.element.querySelector(`[data-peer-id="${selfPeerId}"]`)) === null || _a === void 0 ? void 0 : _a.closest('button');
        const otherRow = (_b = result.element.querySelector(`[data-peer-id="${otherPeerId}"]`)) === null || _b === void 0 ? void 0 : _b.closest('button');
        expect(myRow === null || myRow === void 0 ? void 0 : myRow.querySelector('.reaction-context-menu-delete')).toBeNull();
        expect(otherRow === null || otherRow === void 0 ? void 0 : otherRow.querySelector('.reaction-context-menu-delete')).not.toBeNull();
    }));
    it('does not replace a successful empty full-list response with stale compact data', () => __awaiter(void 0, void 0, void 0, function* () {
        const message = createMessage([peerReaction(otherPeerId.toUserId())]);
        const getMessageReactionsList = vi.fn().mockResolvedValue({
            _: 'messages.messageReactionsList',
            count: 0,
            reactions: [],
            chats: [],
            users: []
        });
        const { args } = createMenuHarness(message, getMessageReactionsList);
        expect(yield createReactionContextMenu(args)).toBeUndefined();
    }));
    it('does not expose compact participant data when the reaction list is private', () => __awaiter(void 0, void 0, void 0, function* () {
        const message = createMessage([peerReaction(otherPeerId.toUserId())]);
        message.reactions.pFlags.can_see_list = undefined;
        const getMessageReactionsList = vi.fn();
        const { args, canDeleteParticipantReactions } = createMenuHarness(message, getMessageReactionsList);
        expect(yield createReactionContextMenu(args)).toBeUndefined();
        expect(getMessageReactionsList).not.toHaveBeenCalled();
        expect(canDeleteParticipantReactions).not.toHaveBeenCalled();
        expect(document.querySelector('.reaction-context-menu-participant')).toBeNull();
    }));
});
describe('deleteParticipantReaction moderation popup launcher', () => {
    beforeEach(() => {
        rootScopeMock.myId = 999..toPeerId(false);
        vi.clearAllMocks();
    });
    it('does not open moderation for a pFlags.my reaction', () => __awaiter(void 0, void 0, void 0, function* () {
        const canDeleteParticipantReactions = vi.fn().mockResolvedValue(true);
        const result = yield deleteParticipantReaction({
            message: createMessage([]),
            participantPeerId: otherPeerId,
            knownReaction: fire,
            isMyReaction: true,
            managers: ((__m) => { mockBackend({reactions: {...__m.appReactionsManager}}); return __m; })({
                appReactionsManager: {
                    canDeleteParticipantReactions
                }
            })
        });
        expect(result).toBeUndefined();
        expect(canDeleteParticipantReactions).not.toHaveBeenCalled();
        expect(createPopupMock).not.toHaveBeenCalled();
    }));
    it('opens singular deletion for a reaction sent as the group itself', () => __awaiter(void 0, void 0, void 0, function* () {
        const canDeleteParticipantReactions = vi.fn().mockResolvedValue(true);
        const message = createMessage([]);
        const result = yield deleteParticipantReaction({
            message,
            participantPeerId: chatPeerId,
            knownReaction: fire,
            managers: ((__m) => { mockBackend({reactions: {...__m.appReactionsManager}}); return __m; })({
                appReactionsManager: {
                    canDeleteParticipantReactions
                }
            })
        });
        expect(result).toBe(true);
        expect(canDeleteParticipantReactions).toHaveBeenCalledWith(chatPeerId);
        expect(createPopupMock).toHaveBeenCalledWith(PopupDeleteMegagroupMessages, {
            reaction: {
                message,
                participantPeerId: chatPeerId,
                knownReaction: fire
            },
            onConfirm: undefined
        });
    }));
    it('opens PopupDeleteMegagroupMessages with the selected reaction', () => __awaiter(void 0, void 0, void 0, function* () {
        const canDeleteParticipantReactions = vi.fn().mockResolvedValue(true);
        const message = createMessage([]);
        const onConfirm = vi.fn();
        const result = yield deleteParticipantReaction({
            message,
            participantPeerId: otherPeerId,
            knownReaction: fire,
            managers: ((__m) => { mockBackend({reactions: {...__m.appReactionsManager}}); return __m; })({
                appReactionsManager: {
                    canDeleteParticipantReactions
                }
            }),
            onConfirm
        });
        expect(result).toBe(true);
        expect(canDeleteParticipantReactions).toHaveBeenCalledOnce();
        expect(canDeleteParticipantReactions).toHaveBeenCalledWith(chatPeerId);
        expect(createPopupMock).toHaveBeenCalledOnce();
        expect(createPopupMock).toHaveBeenCalledWith(PopupDeleteMegagroupMessages, {
            reaction: {
                message,
                participantPeerId: otherPeerId,
                knownReaction: fire
            },
            onConfirm
        });
    }));
});
