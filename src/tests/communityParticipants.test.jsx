var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import '@helpers/peerIdPolyfill';
const mocks = vi.hoisted(() => ({
    collected: undefined,
    confirmationPopup: vi.fn(),
    contextMenuOptions: undefined,
    getPeerTitle: vi.fn(),
    participantSelectorOptions: undefined,
    popupOptions: undefined,
    selector: undefined,
    tab: undefined,
    tabSelectorOptions: undefined,
    toastNew: vi.fn()
}));
vi.mock('@helpers/dom/createParticipantContextMenu', () => ({
    default: (options) => {
        mocks.contextMenuOptions = options;
    }
}));
vi.mock('@components/buttonTsx', () => ({
    default: {
        Corner: (props) => {
            const button = document.createElement('button');
            button.classList.add('btn-corner');
            button.addEventListener('click', props.onClick);
            return button;
        }
    }
}));
vi.mock('@components/communities/useCommunityTabGuard', () => ({
    default: vi.fn()
}));
vi.mock('@components/confirmationPopup', () => ({
    default: mocks.confirmationPopup
}));
vi.mock('@components/popups/pickUser', () => ({
    default: (options) => {
        mocks.popupOptions = options;
        return {
            selector: {
                participants: new Map()
            }
        };
    }
}));
vi.mock('@components/sidebarRight/tabs/participantsSelector', () => ({
    createSelectorForParticipants: (options) => {
        mocks.participantSelectorOptions = options;
        return {
            selector: mocks.selector,
            loadPromise: Promise.resolve()
        };
    },
    createSelectorForTab: (options) => {
        mocks.tabSelectorOptions = options;
        return {
            selector: mocks.selector,
            loadPromise: Promise.resolve()
        };
    }
}));
vi.mock('@components/solidJsTabs/promiseCollector', () => ({
    usePromiseCollector: () => ({
        collect: (promise) => {
            mocks.collected = promise;
        }
    })
}));
vi.mock('@components/solidJsTabs/superTabProvider', () => ({
    useSuperTab: () => [mocks.tab]
}));
vi.mock('@components/toast', () => ({
    toastNew: mocks.toastNew
}));
vi.mock('@components/wrappers/getPeerTitle', () => ({
    default: mocks.getPeerTitle
}));
vi.mock('@components/wrappers/peerTitle', () => ({
    default: vi.fn().mockResolvedValue(document.createTextNode('Admin'))
}));
vi.mock('@lib/langPack', () => ({
    i18n: (key) => document.createTextNode(key)
}));
vi.mock('@lib/rootScope', () => ({
    default: {
        myId: 1..toPeerId(false)
    }
}));
import RemovedUsers from '@components/sidebarRight/tabs/removedUsers';
const communityId = 10;
const chatId = 11;
const participantId = 20..toPeerId(false);
function makeBannedParticipant(peerId = participantId) {
    return {
        _: 'channelParticipantBanned',
        pFlags: { left: true },
        peer: {
            _: 'peerUser',
            user_id: peerId.toUserId()
        },
        kicked_by: 1,
        date: 1,
        banned_rights: {
            _: 'chatBannedRights',
            pFlags: { view_messages: true },
            until_date: 0
        }
    };
}
function createSelector() {
    const list = document.createElement('div');
    const heightContainer = document.createElement('div');
    const scrollableContainer = document.createElement('div');
    const delimiter = document.createElement('div');
    delimiter.classList.add('gradient-delimiter');
    heightContainer.append(list);
    scrollableContainer.append(delimiter, heightContainer);
    const participants = new Map();
    return {
        list,
        heightContainer,
        participants,
        scrollable: {
            container: scrollableContainer,
            append: (...elements) => {
                scrollableContainer.append(...elements);
            }
        },
        deletePeerId: vi.fn((peerId) => {
            var _a;
            (_a = list.querySelector(`[data-peer-id="${peerId}"]`)) === null || _a === void 0 ? void 0 : _a.remove();
        }),
        getElementByKey: (peerId) => {
            return list.querySelector(`[data-peer-id="${peerId}"]`);
        },
        renderResultsFunc: vi.fn((peerIds) => __awaiter(this, void 0, void 0, function* () {
            for (const peerId of peerIds) {
                const row = document.createElement('div');
                row.classList.add('row', 'chatlist-chat');
                row.dataset.peerId = '' + peerId;
                list.append(row);
            }
        }))
    };
}
describe('shared RemovedUsers tab', () => {
    let container;
    let dispose;
    let getParticipant;
    let getParticipantCandidates;
    let getParticipantJoinedChats;
    let getParticipants;
    let toggleParticipantBanned;
    beforeEach(() => {
        vi.clearAllMocks();
        container = document.createElement('div');
        document.body.append(container);
        mocks.selector = createSelector();
        mocks.collected = undefined;
        mocks.contextMenuOptions = undefined;
        mocks.participantSelectorOptions = undefined;
        mocks.popupOptions = undefined;
        mocks.tabSelectorOptions = undefined;
        mocks.confirmationPopup.mockResolvedValue(undefined);
        mocks.getPeerTitle.mockResolvedValue('Alice');
        getParticipant = vi.fn();
        getParticipantCandidates = vi.fn().mockResolvedValue({
            participantIds: [participantId],
            nextOffset: { contacts: 1, recent: 0 },
            isEnd: true
        });
        getParticipantJoinedChats = vi.fn().mockResolvedValue({
            _: 'communities.participantJoinedChats',
            creator_chat_ids: [],
            joined_chat_ids: [],
            chats: [],
            users: []
        });
        getParticipants = vi.fn().mockResolvedValue({
            _: 'channels.channelParticipants',
            count: 0,
            participants: [],
            chats: [],
            users: []
        });
        toggleParticipantBanned = vi.fn().mockResolvedValue(undefined);
        mocks.tab = {
            close: vi.fn(),
            container: document.createElement('div'),
            content: document.createElement('div'),
            listenerSetter: {
                add: (element) => (event, listener) => element.addEventListener(event, listener),
                removeManual: (element) => (event, listener) => element.removeEventListener(event, listener)
            },
            managers: {
                appChatsManager: {
                    getChat: vi.fn(),
                    isBroadcast: vi.fn(),
                    kickFromChat: vi.fn()
                },
                appCommunitiesManager: {
                    getParticipantCandidates,
                    getParticipantJoinedChats,
                    hasRights: vi.fn().mockResolvedValue(true),
                    toggleParticipantBanned
                },
                appProfileManager: {
                    getChannelParticipant: getParticipant,
                    getChannelParticipants: getParticipants
                }
            },
            middlewareHelper: {
                get: () => () => true
            },
            payload: { communityId },
            slider: {}
        };
    });
    afterEach(() => {
        dispose === null || dispose === void 0 ? void 0 : dispose();
        dispose = undefined;
        document.body.replaceChildren();
    });
    function renderTab() {
        return __awaiter(this, void 0, void 0, function* () {
            dispose = render(() => <RemovedUsers />, container);
            yield mocks.collected;
        });
    }
    it('uses the standard selector with server search and pagination', () => __awaiter(void 0, void 0, void 0, function* () {
        const bannedParticipant = makeBannedParticipant();
        getParticipants.mockResolvedValue({
            _: 'channels.channelParticipants',
            count: 1,
            participants: [bannedParticipant],
            chats: [],
            users: []
        });
        yield renderTab();
        expect(mocks.selector.scrollable.container.children[0].classList.contains('sidebar-left-section-container')).toBe(true);
        expect(mocks.selector.scrollable.container.children[1])
            .toBe(mocks.selector.heightContainer);
        expect(mocks.participantSelectorOptions).toBeUndefined();
        expect(mocks.tabSelectorOptions).toMatchObject({
            channelParticipantsUpdatePeerId: communityId.toPeerId(true),
            peerType: ['custom']
        });
        expect(mocks.tabSelectorOptions.peerId).toBeUndefined();
        yield expect(mocks.tabSelectorOptions.getMoreCustom('alice', () => true)).resolves.toEqual({
            result: [participantId],
            isEnd: true
        });
        expect(getParticipants).toHaveBeenCalledWith({
            id: communityId,
            filter: {
                _: 'channelParticipantsKicked',
                q: 'alice'
            },
            offset: 0,
            limit: 50
        });
        expect(mocks.selector.participants.get(participantId))
            .toBe(bannedParticipant);
        expect(mocks.tabSelectorOptions.channelParticipantsUpdateFilter(bannedParticipant)).toBe(true);
        expect(mocks.tabSelectorOptions.channelParticipantsUpdateFilter({
            _: 'channelParticipant',
            user_id: participantId.toUserId(),
            date: 1
        })).toBe(false);
    }));
    it('uses a single-select contact picker and syncs a new ban', () => __awaiter(void 0, void 0, void 0, function* () {
        const bannedParticipant = makeBannedParticipant();
        getParticipant
            .mockRejectedValueOnce({ type: 'COMMUNITY_ID_INVALID' })
            .mockResolvedValueOnce(bannedParticipant);
        yield renderTab();
        mocks.tab.content.querySelector('.btn-corner').click();
        expect(mocks.popupOptions.peerType).toEqual(['custom']);
        expect(mocks.popupOptions.multiSelect).toBeUndefined();
        yield expect(mocks.popupOptions.getMoreCustom('alice', () => true)).resolves.toEqual({
            result: [participantId],
            isEnd: true
        });
        expect(getParticipantCandidates).toHaveBeenCalledWith({
            communityId,
            query: 'alice',
            offset: { contacts: 0, recent: 0 },
            limit: 50,
            kind: 'ban'
        });
        yield mocks.popupOptions.onSelect([{ peerId: participantId }]);
        expect(getParticipantJoinedChats).not.toHaveBeenCalled();
        expect(mocks.confirmationPopup).not.toHaveBeenCalled();
        expect(toggleParticipantBanned).toHaveBeenCalledWith({
            communityId,
            participantId
        });
        expect(mocks.selector.participants.get(participantId))
            .toBe(bannedParticipant);
        expect(mocks.selector.renderResultsFunc).toHaveBeenCalledWith([participantId], false);
    }));
    it('rejects a creator or non-editable administrator before banning', () => __awaiter(void 0, void 0, void 0, function* () {
        getParticipant.mockResolvedValue({
            _: 'channelParticipantAdmin',
            pFlags: {},
            user_id: participantId.toUserId(),
            promoted_by: 2,
            date: 1,
            admin_rights: { _: 'chatAdminRights', pFlags: {} }
        });
        yield renderTab();
        mocks.tab.content.querySelector('.btn-corner').click();
        yield mocks.popupOptions.onSelect([{ peerId: participantId }]);
        expect(mocks.toastNew).toHaveBeenCalledWith({
            langPackKey: 'AddBannedErrorAdmin'
        });
        expect(getParticipantJoinedChats).not.toHaveBeenCalled();
        expect(toggleParticipantBanned).not.toHaveBeenCalled();
    }));
    it('unbans through the standard participant context menu adapter', () => __awaiter(void 0, void 0, void 0, function* () {
        const participant = makeBannedParticipant();
        mocks.selector.participants.set(participantId, participant);
        yield mocks.selector.renderResultsFunc([participantId]);
        yield renderTab();
        yield mocks.contextMenuOptions.bannedParticipantAdapter.unban(participantId, participant);
        expect(toggleParticipantBanned).toHaveBeenCalledWith({
            communityId,
            participantId,
            unban: true
        });
        expect(mocks.selector.participants.has(participantId)).toBe(false);
        expect(mocks.selector.deletePeerId).toHaveBeenCalledWith(participantId);
    }));
    it('preserves the existing chat Removed Users path', () => __awaiter(void 0, void 0, void 0, function* () {
        mocks.tab.payload = { chatId };
        mocks.tab.managers.appChatsManager.getChat.mockResolvedValue({
            _: 'channel',
            pFlags: { creator: true },
            id: chatId,
            access_hash: '1',
            title: 'Chat',
            photo: { _: 'chatPhotoEmpty' },
            date: 1
        });
        mocks.tab.managers.appChatsManager.isBroadcast.mockResolvedValue(false);
        yield renderTab();
        expect(mocks.tabSelectorOptions).toBeUndefined();
        expect(mocks.participantSelectorOptions).toMatchObject({
            peerId: chatId.toPeerId(true)
        });
        expect(mocks.contextMenuOptions.bannedParticipantAdapter).toBeUndefined();
    }));
    it('does not finish initialization after the Solid root is disposed', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolveRights;
        mocks.tab.managers.appCommunitiesManager.hasRights.mockReturnValue(new Promise((resolve) => {
            resolveRights = resolve;
        }));
        dispose = render(() => <RemovedUsers />, container);
        const collected = mocks.collected;
        dispose();
        dispose = undefined;
        resolveRights(true);
        yield collected;
        expect(mocks.tabSelectorOptions).toBeUndefined();
        expect(mocks.tab.content.childElementCount).toBe(0);
        expect(mocks.tab.container.classList)
            .not.toContain('removed-users-container');
    }));
});
