var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@helpers/peerIdPolyfill';
const mocks = vi.hoisted(() => ({
    contextMenuOptions: undefined,
    chats: new Map(),
    peers: new Map(),
    dialogs: new Map(),
    isDialogUnread: vi.fn(),
    isPeerLocalMuted: vi.fn(),
    getDialogFilters: vi.fn(),
    getDeleteButtonText: vi.fn()
}));
vi.mock('@helpers/dom/createContextMenu', () => ({
    default: (options) => {
        mocks.contextMenuOptions = options;
        return options;
    }
}));
vi.mock('@environment/sharedWorkerSupport', () => ({ default: true }));
vi.mock('@lib/appDialogsManager', () => ({
    default: {
        filterId: 0,
        openDialogInNewTab: vi.fn(),
        toggleForumTabByPeerId: vi.fn()
    },
    findDialogListElement: (target) => target
}));
vi.mock('@lib/appImManager', () => ({
    default: { toggleViewAsMessages: vi.fn() }
}));
vi.mock('@lib/apiManagerProxy', () => ({
    default: {
        getChat: (chatId) => mocks.chats.get(+chatId),
        getPeer: (peerId) => mocks.peers.get(+peerId),
        getCommunityDialog: () => undefined,
        isForum: () => false,
        isBotforum: () => false
    }
}));
vi.mock('@lib/rootScope', () => ({
    default: { myId: 1..toPeerId(false) }
}));
vi.mock('@stores/appSettings', () => ({
    useAppSettings: () => [{ savedAsForum: false }]
}));
vi.mock('@lib/langPack', () => ({
    i18n: (key) => document.createTextNode(key),
    _i18n: vi.fn()
}));
vi.mock('@components/createSubmenuTrigger', () => ({
    // keep the item itself — only its submenu machinery is out of scope here
    default: ({ options }) => (Object.assign(Object.assign({}, options), { onClick: vi.fn() }))
}));
vi.mock('@components/popups', () => ({ default: { createPopup: vi.fn() } }));
vi.mock('@components/popups/deleteDialog', () => ({ default: vi.fn() }));
vi.mock('@components/popups/mute', () => ({ default: vi.fn() }));
vi.mock('@components/popups/limit', () => ({ default: vi.fn() }));
vi.mock('@components/popups/chatPreview', () => ({
    default: vi.fn(),
    chatPreviewAnchorFromDialogRow: vi.fn()
}));
vi.mock('@components/toast', () => ({ toastNew: vi.fn() }));
vi.mock('@components/confirmationPopup', () => ({ default: vi.fn() }));
vi.mock('@components/wrappers/getPeerTitle', () => ({ default: vi.fn() }));
vi.mock('@components/chat/removeFee', () => ({ openRemoveFeePopup: vi.fn() }));
vi.mock('@components/communities/leaveCommunity', () => ({
    default: vi.fn(),
    canLeaveCommunity: () => true
}));
vi.mock('@components/clearHistory', () => ({default: vi.fn()}));
import DialogsContextMenu from '@components/dialogsContextMenu';
import {mockBackend} from '@/tests/helpers/mockBackend';
const communityId = 10;
const communityPeerId = communityId.toPeerId(true);
const chatId = 20;
const peerId = chatId.toPeerId(true);
const managers = ((__m) => { mockBackend({communities: {...__m.appCommunitiesManager}, chats: {...__m.appChatsManager}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, account: {...__m.appNotificationsManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, dialogs: {...__m.dialogsStorage, ...__m.filtersStorage}}); return __m; })({
    appCommunitiesManager: {
        isCommunityMuted: vi.fn(),
        markCommunityRead: vi.fn(),
        toggleCollapsedInDialogs: vi.fn(),
        toggleCommunityPin: vi.fn(),
        togglePeerLink: vi.fn()
    },
    appChatsManager: {
        getChat: (id) => __awaiter(void 0, void 0, void 0, function* () { return mocks.chats.get(+id); })
    },
    appMessagesManager: {
        isDialogUnread: mocks.isDialogUnread,
        toggleDialogPin: vi.fn(() => Promise.resolve())
    },
    appNotificationsManager: {
        isPeerLocalMuted: mocks.isPeerLocalMuted
    },
    appPeersManager: {
        getDeleteButtonText: mocks.getDeleteButtonText
    },
    dialogsStorage: {
        getAnyDialog: (id) => __awaiter(void 0, void 0, void 0, function* () { return mocks.dialogs.get(+id); }),
        canManageTopic: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return false; }))
    },
    filtersStorage: {
        getDialogFilters: mocks.getDialogFilters
    }
});
function makeRow(options) {
    const li = document.createElement('li');
    li.classList.add('chatlist-chat');
    li.dataset.peerId = '' + options.peerId;
    if (options.communityId !== undefined) {
        li.dataset.communityId = '' + options.communityId;
    }
    if (options.communityChatKind) {
        li.dataset.communityChatKind = options.communityChatKind;
    }
    if (options.threadId !== undefined) {
        li.dataset.threadId = '' + options.threadId;
    }
    return li;
}
function openMenu(li) {
    return __awaiter(this, void 0, void 0, function* () {
        const menu = new DialogsContextMenu(managers);
        menu.attach(document.createElement('ul'));
        yield mocks.contextMenuOptions.onOpen(undefined, li);
        const buttons = [];
        for (const button of mocks.contextMenuOptions.buttons) {
            if (!button.verify || (yield button.verify())) {
                buttons.push(button);
            }
        }
        return buttons;
    });
}
const texts = (buttons) => buttons.map((button) => button.text);
describe('DialogsContextMenu on a Community chat row', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.contextMenuOptions = undefined;
        mocks.chats = new Map([
            [+communityId, {
                    _: 'community',
                    id: communityId,
                    pFlags: { collapsed_in_dialogs: true },
                    admin_rights: { _: 'chatAdminRights', pFlags: { manage_linked_peers: true } }
                }],
            [+chatId, { _: 'channel', id: chatId, pFlags: { megagroup: true } }]
        ]);
        mocks.peers = new Map([
            [+communityPeerId, mocks.chats.get(+communityId)],
            [+peerId, mocks.chats.get(+chatId)]
        ]);
        mocks.dialogs = new Map([
            [+peerId, { _: 'dialog', peerId, folder_id: 0, unread_count: 3, pFlags: {} }]
        ]);
        // as async as the real manager proxy — `!promise` is always false, so a missing
        // await here is exactly what hides the Mute item
        managers.appCommunitiesManager.isCommunityMuted.mockResolvedValue(false);
        mocks.isDialogUnread.mockResolvedValue(true);
        mocks.isPeerLocalMuted.mockResolvedValue(true);
        mocks.getDialogFilters.mockResolvedValue([
            { id: 0 },
            { id: 1 },
            { id: 2 }
        ]);
        mocks.getDeleteButtonText.mockResolvedValue('DeleteChat');
    });
    it('offers the regular dialog actions on a joined chat', () => __awaiter(void 0, void 0, void 0, function* () {
        const buttons = yield openMenu(makeRow({
            peerId,
            communityId,
            communityChatKind: 'joined'
        }));
        expect(texts(buttons)).toEqual([
            'OpenInNewTab',
            'ChatList.Context.Preview',
            'MarkAsRead',
            'ChatList.Context.Unmute',
            'Community.RemoveChat',
            'ClearHistory',
            'Delete'
        ]);
    }));
    it('drops the chat-list placement actions while the Community is folded', () => __awaiter(void 0, void 0, void 0, function* () {
        const buttons = yield openMenu(makeRow({
            peerId,
            communityId,
            communityChatKind: 'joined'
        }));
        expect(texts(buttons)).not.toContain('AddToFolder');
        expect(texts(buttons)).not.toContain('ChatList.Context.Pin');
        expect(texts(buttons)).not.toContain('Archive');
    }));
    it('offers them back once the Community shows its chats separately', () => __awaiter(void 0, void 0, void 0, function* () {
        mocks.chats.get(+communityId).pFlags = {};
        const buttons = yield openMenu(makeRow({
            peerId,
            communityId,
            communityChatKind: 'joined'
        }));
        expect(texts(buttons)).toEqual([
            'OpenInNewTab',
            'ChatList.Context.Preview',
            'MarkAsRead',
            'AddToFolder',
            'ChatList.Context.Pin',
            'ChatList.Context.Unmute',
            'Archive',
            'Community.RemoveChat',
            'ClearHistory',
            'Delete'
        ]);
    }));
    it('keeps a chat we only watch down to what it can actually do', () => __awaiter(void 0, void 0, void 0, function* () {
        mocks.dialogs.clear();
        const buttons = yield openMenu(makeRow({
            peerId,
            communityId,
            communityChatKind: 'viewable'
        }));
        // no dialog of its own, so nothing that acts on one — but its history is previewable
        expect(texts(buttons)).toEqual([
            'OpenInNewTab',
            'ChatList.Context.Preview',
            'Community.RemoveChat'
        ]);
    }));
    it('leaves a chat we cannot even open with the link action alone', () => __awaiter(void 0, void 0, void 0, function* () {
        mocks.dialogs.clear();
        for (const kind of ['requestable', 'hidden']) {
            const buttons = yield openMenu(makeRow({
                peerId,
                communityId,
                communityChatKind: kind
            }));
            // nothing that opens or reads a chat we have no access to
            expect(texts(buttons)).toEqual(['Community.RemoveChat']);
        }
    }));
    it('gives no menu at all on such a chat when we cannot manage the links', () => __awaiter(void 0, void 0, void 0, function* () {
        mocks.dialogs.clear();
        mocks.chats.get(+communityId).admin_rights = undefined;
        const buttons = yield openMenu(makeRow({
            peerId,
            communityId,
            communityChatKind: 'requestable'
        }));
        expect(texts(buttons)).toEqual([]);
    }));
    it('offers the Community-wide actions on the Community row itself', () => __awaiter(void 0, void 0, void 0, function* () {
        const buttons = yield openMenu(makeRow({
            peerId: communityPeerId,
            communityId
        }));
        expect(texts(buttons)).toEqual([
            'OpenInNewTab',
            'Community.View',
            'ChatList.Context.Pin',
            'ChatList.Context.Mute',
            'Community.ShowSeparately',
            'Community.Leave'
        ]);
        // unlinking a chat from the Community means nothing on the Community itself
        expect(texts(buttons)).not.toContain('Community.RemoveChat');
    }));
    it('flips that to Unmute once the whole Community is muted', () => __awaiter(void 0, void 0, void 0, function* () {
        managers.appCommunitiesManager.isCommunityMuted.mockResolvedValue(true);
        const buttons = yield openMenu(makeRow({
            peerId: communityPeerId,
            communityId
        }));
        expect(texts(buttons)).toContain('ChatList.Context.Unmute');
        expect(texts(buttons)).not.toContain('ChatList.Context.Mute');
    }));
    it('opens the menu for a saved dialog and toggles pin cleanly', () => __awaiter(void 0, void 0, void 0, function* () {
        const savedPeerId = 42..toPeerId(false);
        mocks.dialogs.set(+savedPeerId, {
            _: 'savedDialog',
            peerId: savedPeerId,
            savedPeerId,
            pFlags: {}
        });
        const buttons = yield openMenu(makeRow({
            peerId: savedPeerId,
            threadId: savedPeerId
        }));
        expect(texts(buttons)).toContain('ChatList.Context.Pin');
        expect(texts(buttons)).toContain('Delete');
        const pinButton = buttons.find((button) => button.text === 'ChatList.Context.Pin');
        pinButton.onClick();
        expect(managers.appMessagesManager.toggleDialogPin).toHaveBeenCalledWith({
            peerId: savedPeerId,
            filterId: undefined,
            topicOrSavedId: savedPeerId
        });
    }));
    it('opens the menu for a forum topic and checks topic management rights', () => __awaiter(void 0, void 0, void 0, function* () {
        managers.dialogsStorage.canManageTopic.mockResolvedValueOnce(true);
        mocks.dialogs.set(+peerId, {
            _: 'forumTopic',
            id: 77,
            peerId,
            pFlags: {}
        });
        const buttons = yield openMenu(makeRow({
            peerId,
            threadId: 77
        }));
        expect(managers.dialogsStorage.canManageTopic).toHaveBeenCalledTimes(1);
        expect(texts(buttons)).toContain('CloseTopic');
        expect(texts(buttons)).not.toContain('RestartTopic');
    }));
});
