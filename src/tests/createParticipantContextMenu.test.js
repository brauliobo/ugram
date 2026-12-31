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
    appImManager: {
        setInnerPeer: vi.fn()
    },
    contextMenuOptions: undefined,
    getChat: vi.fn(),
    hasRights: vi.fn(),
    isBroadcast: vi.fn()
}));
vi.mock('@helpers/dom/createContextMenu', () => ({
    default: (options) => {
        mocks.contextMenuOptions = options;
        return options;
    }
}));
vi.mock('@helpers/dom/findUpClassName', () => ({
    default: (target) => target
}));
vi.mock('@components/addChatUsers', () => ({
    handleMissingInvitees: vi.fn()
}));
vi.mock('@components/solidJsTabs/tabs', () => ({
    openUserPermissionsTab: vi.fn()
}));
vi.mock('@lib/appImManager', () => ({
    default: mocks.appImManager
}));
vi.mock('@backend', async() => {
    const {default: telegramModel} = await vi.importActual('@/backends/telegram/model/index.js');
    return {
        default: {
            model: telegramModel,
            chats: {
                addToChat: vi.fn(),
                editBanned: vi.fn(),
                getChat: mocks.getChat,
                hasRights: mocks.hasRights,
                isBroadcast: mocks.isBroadcast,
                kickFromChat: vi.fn()
            }
        }
    };
});
vi.mock('@lib/rootScope', () => ({
    default: {
        myId: 1..toPeerId(false),
        managers: {
            appChatsManager: {
                addToChat: vi.fn(),
                editBanned: vi.fn(),
                getChat: mocks.getChat,
                hasRights: mocks.hasRights,
                isBroadcast: mocks.isBroadcast,
                kickFromChat: vi.fn()
            }
        }
    }
}));
import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
const chatId = 10;
const participantId = 20..toPeerId(false);
function makeParticipant() {
    return {
        _: 'channelParticipantBanned',
        pFlags: { left: true },
        peer: {
            _: 'peerUser',
            user_id: participantId.toUserId()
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
function openContextMenu(target) {
    return __awaiter(this, void 0, void 0, function* () {
        mocks.contextMenuOptions.findElement({ target });
        yield mocks.contextMenuOptions.onOpen();
        return mocks.contextMenuOptions.buttons.filter((button) => {
            return !button.verify || button.verify();
        });
    });
}
describe('createParticipantContextMenu', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.contextMenuOptions = undefined;
        mocks.getChat.mockResolvedValue({
            _: 'channel',
            pFlags: { megagroup: true, creator: true },
            id: chatId,
            access_hash: '1',
            title: 'Chat',
            photo: { _: 'chatPhotoEmpty' },
            date: 1
        });
        mocks.hasRights.mockResolvedValue(true);
        mocks.isBroadcast.mockResolvedValue(false);
    });
    it('uses the standard menu shell with a Community unban adapter', () => __awaiter(void 0, void 0, void 0, function* () {
        const participant = makeParticipant();
        const hasRights = vi.fn().mockResolvedValue(true);
        const unban = vi.fn();
        const target = document.createElement('div');
        target.classList.add('chatlist-chat');
        target.dataset.peerId = '' + participantId;
        createParticipantContextMenu({
            listenTo: document.createElement('div'),
            slider: {},
            chatId,
            participants: new Map([[participantId, participant]]),
            bannedParticipantAdapter: {
                hasRights,
                unban
            }
        });
        const buttons = yield openContextMenu(target);
        expect(buttons.map((button) => button.text)).toEqual([
            'SendMessage',
            'Delete'
        ]);
        expect(mocks.getChat).not.toHaveBeenCalled();
        expect(hasRights).toHaveBeenCalledOnce();
        buttons.find((button) => button.text === 'SendMessage').onClick();
        expect(mocks.appImManager.setInnerPeer).toHaveBeenCalledWith({
            peerId: participantId
        });
        yield buttons.find((button) => button.text === 'Delete').onClick();
        expect(unban).toHaveBeenCalledWith(participantId, participant);
    }));
    it('preserves the normal chat Removed Users actions', () => __awaiter(void 0, void 0, void 0, function* () {
        const participant = makeParticipant();
        const target = document.createElement('div');
        target.classList.add('chatlist-chat');
        target.dataset.peerId = '' + participantId;
        createParticipantContextMenu({
            listenTo: document.createElement('div'),
            slider: {},
            chatId,
            participants: new Map([[participantId, participant]])
        });
        const buttons = yield openContextMenu(target);
        expect(buttons.map((button) => button.text)).toEqual([
            'SendMessage',
            'AddToGroup',
            'SetAsAdmin',
            'Delete'
        ]);
        expect(mocks.getChat).toHaveBeenCalledWith(chatId);
        expect(mocks.hasRights).toHaveBeenCalledTimes(2);
    }));
});
