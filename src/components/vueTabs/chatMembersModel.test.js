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
import {
    createChatMembersController,
    formatChatMemberSubtitle,
    getChatMemberActions,
    getChatMemberRoleBadge,
    getChatMembersState
} from '@components/vueTabs/chatMembersModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
const chat = {
    _: 'chat',
    id: 42,
    title: 'Members',
    participants_count: 250,
    pFlags: { creator: true }
};
function makeManagers(overrides = {}) {
    return Object.assign(((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}}); return __m; })({ appChatsManager: {
            getChat: vi.fn().mockResolvedValue(chat),
            hasRights: vi.fn().mockResolvedValue(true),
            isBroadcast: vi.fn().mockResolvedValue(false),
            toggleParticipantsHidden: vi.fn().mockResolvedValue(undefined)
        }, appProfileManager: {
            getChannelFull: vi.fn().mockResolvedValue({ pFlags: { participants_hidden: true } })
        }, getAppConfig: vi.fn().mockResolvedValue({ hidden_members_group_size_min: 200 }) }), overrides);
}
describe('chat members model', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });
    it('derives member controls from chat rights and the app-config threshold', () => {
        const state = getChatMembersState(chat, false, { pFlags: { participants_hidden: true } }, 200);
        expect(state).toMatchObject({
            titleKey: 'GroupMembers',
            canAddMembers: true,
            canHideMembers: true,
            participantsHidden: true
        });
    });
    it('preserves participant type and admin authorization for restrict and remove actions', () => {
        const keys = (participant, options = {}) => getChatMemberActions({
            canChangePermissions: true,
            canManageAdmins: true,
            chat: Object.assign({}, chat, { pFlags: { creator: false } }),
            myId: 10,
            participant,
            peerId: options.peerId || 20
        }).map(({ key }) => key);
        expect(keys({ _: 'channelParticipant', user_id: 20 })).toEqual(['message', 'promote', 'restrict', 'remove']);
        expect(keys({ _: 'channelParticipantCreator', user_id: 20 })).toEqual(['message']);
        expect(keys({ _: 'channelParticipantAdmin', promoted_by: 30, user_id: 20 })).toEqual(['message']);
        expect(keys({ _: 'channelParticipantAdmin', promoted_by: 10, user_id: 20 })).toEqual(['message', 'promote', 'remove']);
        expect(keys({ _: 'channelParticipantBanned', pFlags: { left: false }, user_id: 20 })).toEqual(['message', 'promote', 'restrict', 'remove']);
        expect(keys({ _: 'channelParticipantBanned', pFlags: { left: true }, user_id: 20 })).toEqual(['message', 'promote']);
        expect(keys({ _: 'chatParticipant', user_id: 10 }, { peerId: 10 })).toEqual(['message', 'promote', 'restrict']);
    });
    it('loads through managers and delegates the hide-members mutation', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = makeManagers();
        const controller = createChatMembersController({ chatId: 42, managers });
        yield expect(controller.load()).resolves.toMatchObject({
            canHideMembers: true,
            participantsHidden: true
        });
        yield controller.toggleParticipantsHidden(false);
        expect(managers.appChatsManager.getChat).toHaveBeenCalledWith(42);
        expect(managers.appChatsManager.isBroadcast).toHaveBeenCalledWith(42);
        expect(managers.appChatsManager.hasRights).toHaveBeenCalledWith(42, 'change_permissions');
        expect(managers.appChatsManager.hasRights).toHaveBeenCalledWith(42, 'add_admins');
        expect(managers.appProfileManager.getChannelFull).toHaveBeenCalledWith(42);
        expect(managers.getAppConfig).toHaveBeenCalledOnce();
        expect(managers.appChatsManager.toggleParticipantsHidden).toHaveBeenCalledWith(42, false);
    }));
    it('does not mutate through managers after disposal', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = makeManagers();
        const controller = createChatMembersController({ chatId: 42, managers });
        controller.dispose();
        yield expect(controller.load()).resolves.toBeUndefined();
        yield controller.toggleParticipantsHidden(true);
        expect(managers.appChatsManager.getChat).not.toHaveBeenCalled();
        expect(managers.appChatsManager.toggleParticipantsHidden).not.toHaveBeenCalled();
    }));

    it('formats participant join dates and admin/creator badges', () => {
        const t = (key, args) => {
            if(key === 'PeerInfo.JoinedAt') return `Joined ${args[0]}`;
            if(key === 'Creator') return 'Owner';
            if(key === 'Admin') return 'Admin';
            return key;
        };
        const joined = formatChatMemberSubtitle({_: 'channelParticipant', user_id: 1, date: 1789229947}, t);
        expect(joined.startsWith('Joined ')).toBe(true);
        expect(joined.length).toBeGreaterThan('Joined '.length);
        expect(formatChatMemberSubtitle({_: 'channelParticipantCreator', user_id: 2}, t)).toBe('');
        expect(getChatMemberRoleBadge({_: 'channelParticipantCreator', user_id: 2}, t)).toBe('Owner');
        expect(getChatMemberRoleBadge({_: 'channelParticipantAdmin', user_id: 3, rank: 'Mod'}, t)).toBe('Mod');
        expect(getChatMemberRoleBadge({_: 'channelParticipant', user_id: 4}, t)).toBe('');
    });
});
