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
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createUserPermissionsController } from '@components/vueTabs/userPermissionsModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
const myId = 1..toPeerId(false);
const participantId = 20..toPeerId(false);
function makeTab() {
    return {
        header: document.createElement('div'),
        title: document.createElement('div'),
        container: document.createElement('div'),
        content: document.createElement('div'),
        middleware: (() => true),
        slider: {},
        close: vi.fn(() => true),
        setConfirmationGuard: vi.fn()
    };
}
function makeUser() {
    return {
        _: 'user',
        id: participantId.toUserId(),
        pFlags: {},
        first_name: 'Admin',
        username: 'admin'
    };
}
function makeChannel() {
    return {
        _: 'channel',
        id: 10,
        access_hash: 1,
        title: 'Group',
        date: 1,
        pFlags: { megagroup: true },
        default_banned_rights: {
            _: 'chatBannedRights',
            until_date: 0,
            pFlags: {}
        }
    };
}
function makeCommunity() {
    return {
        _: 'community',
        id: 10,
        access_hash: 1,
        title: 'Community',
        date: 1,
        pFlags: { creator: true },
        admin_rights: {
            _: 'chatAdminRights',
            pFlags: {
                change_info: true,
                manage_linked_peers: true,
                ban_users: true,
                add_admins: true
            }
        }
    };
}
function makeManagers(options) {
    return ((__m) => { mockBackend({chats: {...__m.appChatsManager}, communities: {...__m.appCommunitiesManager}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, profile: {...__m.appProfileManager}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
        appChatsManager: {
            getChat: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return options.chat; })),
            isChannel: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return !!options.isChannel; })),
            editAdmin: (options.editAdmin || vi.fn(() => __awaiter(this, void 0, void 0, function* () { return options.chat.id; }))),
            editBanned: (options.editBanned || vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; }))),
            clearChannelParticipantBannedRights: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; })),
            kickFromChat: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; })),
            toggleJoinRequest: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; }))
        },
        appCommunitiesManager: {
            reloadCommunity: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; }))
        },
        appUsersManager: {
            getUser: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return makeUser(); }))
        },
        appPeersManager: {
            isAnyGroup: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return !!options.isGroup; }))
        },
        appProfileManager: {
            getChannelFull: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({ guard_bot_id: undefined }); }))
        },
        appMessagesManager: {
            addBotToChat: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; })),
            startBot: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; }))
        }
    });
}
describe('user permissions controller', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });
    it('loads chat restrictions, derives banned rights, and saves through appChatsManager', () => __awaiter(void 0, void 0, void 0, function* () {
        const tab = makeTab();
        const participant = {
            _: 'channelParticipantBanned',
            pFlags: {},
            peer: {
                _: 'peerUser',
                user_id: participantId.toUserId()
            },
            date: 1,
            banned_rights: {
                _: 'chatBannedRights',
                until_date: 0,
                pFlags: {}
            },
            kicked_by: myId
        };
        const editBanned = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }));
        const managers = makeManagers({
            chat: makeChannel(),
            isChannel: true,
            editBanned
        });
        const controller = createUserPermissionsController({
            tab,
            payload: {
                participant,
                chatId: 10,
                userId: participantId.toUserId()
            },
            managers,
            myId
        });
        yield controller.start();
        expect(controller.getSnapshot()).toMatchObject({
            isReady: true,
            isAdminMode: false,
            canClearException: true,
            duration: expect.any(Number)
        });
        controller.setField('send_photos', false);
        controller.setDuration(86400);
        expect(controller.getSnapshot().hasChanges).toBe(true);
        yield expect(controller.save()).resolves.toBe(true);
        expect(editBanned).toHaveBeenCalledWith(10, participant, expect.objectContaining({
            _: 'chatBannedRights',
            until_date: 86400,
            pFlags: expect.objectContaining({ send_photos: true })
        }));
        expect(tab.close).toHaveBeenCalledOnce();
    }));
    it('preserves community admin rights and routes updates through editAdmin', () => __awaiter(void 0, void 0, void 0, function* () {
        const tab = makeTab();
        const originalRights = {
            _: 'chatAdminRights',
            pFlags: {
                change_info: true,
                manage_linked_peers: true,
                ban_users: true,
                add_admins: true,
                other: true
            }
        };
        const participant = {
            _: 'channelParticipantAdmin',
            pFlags: { can_edit: true },
            user_id: participantId.toUserId(),
            promoted_by: myId.toUserId(),
            date: 1,
            admin_rights: originalRights,
            rank: 'Custom rank'
        };
        const editAdmin = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return participant; }));
        const onUpdated = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }));
        const managers = makeManagers({
            chat: makeCommunity(),
            editAdmin
        });
        const controller = createUserPermissionsController({
            tab,
            payload: {
                communityId: 10,
                participantId,
                participant,
                editingAdmin: true,
                onUpdated
            },
            managers,
            myId
        });
        yield controller.start();
        expect(controller.getSnapshot()).toMatchObject({
            isReady: true,
            isAdminMode: true,
            canEdit: true,
            rank: 'Custom rank'
        });
        controller.setField('change_info', false);
        yield expect(controller.save()).resolves.toBe(true);
        expect(editAdmin).toHaveBeenCalledWith(10, participant, expect.objectContaining({
            _: 'chatAdminRights',
            pFlags: expect.not.objectContaining({ change_info: true })
        }), 'Custom rank', true);
        expect(onUpdated).toHaveBeenCalledWith(participant);
        expect(tab.close).toHaveBeenCalledOnce();
    }));
    it('does not mark a read-only community creator dirty on open', () => __awaiter(void 0, void 0, void 0, function* () {
        const tab = makeTab();
        const participant = {
            _: 'channelParticipantCreator',
            pFlags: {},
            user_id: participantId.toUserId(),
            admin_rights: makeCommunity().admin_rights
        };
        const editAdmin = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return participant; }));
        const managers = makeManagers({ chat: makeCommunity(), editAdmin });
        const controller = createUserPermissionsController({
            tab,
            payload: {
                communityId: 10,
                participantId,
                participant,
                editingAdmin: true
            },
            managers,
            myId
        });
        yield controller.start();
        expect(controller.getSnapshot().hasChanges).toBe(false);
        yield expect(controller.save()).resolves.toBe(false);
        expect(editAdmin).not.toHaveBeenCalled();
    }));
});
