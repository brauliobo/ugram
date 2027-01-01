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
import { ChatRight } from '@backend/model';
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
function setupServices(options) {
    mockBackend({
        chats: {
            getChat: vi.fn(async() => options.chat),
            isChannel: vi.fn(async() => !!options.isChannel),
            editAdmin: options.editAdmin || vi.fn(async() => options.chat.id),
            editBanned: options.editBanned || vi.fn(async() => undefined),
            clearChannelParticipantBannedRights: vi.fn(async() => undefined),
            kickFromChat: vi.fn(async() => undefined),
            toggleJoinRequest: vi.fn(async() => undefined)
        },
        communities: {
            reloadCommunity: vi.fn(async() => undefined)
        },
        users: {
            getUser: vi.fn(async() => makeUser())
        },
        peers: {
            isAnyGroup: vi.fn(async() => !!options.isGroup)
        },
        profile: {
            getChannelFull: vi.fn(async() => ({ guard_bot_id: undefined }))
        },
        messages: {
            addBotToChat: vi.fn(async() => undefined),
            startBot: vi.fn(async() => undefined)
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
        const editBanned = vi.fn(async() => undefined);
        setupServices({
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
            myId
        });
        yield controller.start();
        expect(controller.getSnapshot()).toMatchObject({
            isReady: true,
            isAdminMode: false,
            canClearException: true,
            duration: expect.any(Number)
        });
        controller.setField(ChatRight.SEND_PHOTOS, false);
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
        const editAdmin = vi.fn(async() => participant);
        const onUpdated = vi.fn(async() => undefined);
        setupServices({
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
            myId
        });
        yield controller.start();
        expect(controller.getSnapshot()).toMatchObject({
            isReady: true,
            isAdminMode: true,
            canEdit: true,
            rank: 'Custom rank'
        });
        controller.setField(ChatRight.CHANGE_INFO, false);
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
        const editAdmin = vi.fn(async() => participant);
        setupServices({ chat: makeCommunity(), editAdmin });
        const controller = createUserPermissionsController({
            tab,
            payload: {
                communityId: 10,
                participantId,
                participant,
                editingAdmin: true
            },
            myId
        });
        yield controller.start();
        expect(controller.getSnapshot().hasChanges).toBe(false);
        yield expect(controller.save()).resolves.toBe(false);
        expect(editAdmin).not.toHaveBeenCalled();
    }));
    it('builds deep-equal admin and banned rights TL payloads and round-trips through neutral fields', async() => {
        const {
            createAdminPermissionFields,
            createRestrictionPermissionFields,
            takeOutAdminRights,
            takeOutBannedRights
        } = await import('@components/vueTabs/userPermissionsModel');
        const channel = {
            _: 'channel',
            id: 55,
            pFlags: {creator: true, megagroup: true},
            default_banned_rights: {
                _: 'chatBannedRights',
                until_date: 0,
                pFlags: {send_polls: true}
            }
        };
        const originalAdminRights = {
            _: 'chatAdminRights',
            pFlags: {
                change_info: true,
                delete_messages: true,
                manage_linked_peers: true,
                other: true
            }
        };
        const adminFields = createAdminPermissionFields({
            chat: channel,
            participant: {_: 'channelParticipantAdmin', pFlags: {}, user_id: 7, admin_rights: originalAdminRights},
            rights: originalAdminRights,
            canEdit: true
        });
        const rebuiltAdmin = takeOutAdminRights(adminFields, {
            chat: channel,
            originalRights: originalAdminRights,
            preserveUnhandledRights: false
        });
        expect(rebuiltAdmin).toStrictEqual({
            _: 'chatAdminRights',
            pFlags: {
                change_info: true,
                delete_messages: true,
                manage_linked_peers: true,
                other: true
            }
        });
        expect('ban_users' in rebuiltAdmin.pFlags).toBe(false);

        const restrictionFields = createRestrictionPermissionFields({
            chat: channel,
            rights: channel.default_banned_rights,
            forChat: true
        });
        const sendPlain = restrictionFields.find((f) => f.key === ChatRight.SEND_TEXT);
        sendPlain.checked = false;
        const rebuiltBanned = takeOutBannedRights(restrictionFields, 1700000000, {
            _: 'chatBannedRights',
            until_date: 0,
            pFlags: {manage_linked_peers: true}
        });
        expect(rebuiltBanned).toStrictEqual({
            _: 'chatBannedRights',
            until_date: 1700000000,
            pFlags: {
                send_plain: true,
                send_polls: true,
                manage_linked_peers: true
            }
        });
        expect('send_media' in rebuiltBanned.pFlags).toBe(false);
        const roundTripped = createRestrictionPermissionFields({
            chat: channel,
            rights: rebuiltBanned,
            forChat: true
        });
        expect(roundTripped.find((f) => f.key === ChatRight.SEND_TEXT).checked).toBe(false);
        expect(roundTripped.find((f) => f.key === ChatRight.SEND_POLLS).checked).toBe(false);
        expect(roundTripped.find((f) => f.key === ChatRight.SEND_PHOTOS).checked).toBe(true);
    });
});
