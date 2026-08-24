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
import { createChatMembersController, getChatMembersState } from '@components/vueTabs/chatMembersModel';
const chat = {
    _: 'chat',
    id: 42,
    title: 'Members',
    participants_count: 250,
    pFlags: { creator: true }
};
function makeManagers(overrides = {}) {
    return Object.assign({ appChatsManager: {
            getChat: vi.fn().mockResolvedValue(chat),
            isBroadcast: vi.fn().mockResolvedValue(false),
            toggleParticipantsHidden: vi.fn().mockResolvedValue(undefined)
        }, appProfileManager: {
            getChannelFull: vi.fn().mockResolvedValue({ pFlags: { participants_hidden: true } })
        }, getAppConfig: vi.fn().mockResolvedValue({ hidden_members_group_size_min: 200 }) }, overrides);
}
describe('chat members model', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });
    it('derives member controls from chat rights and the app-config threshold', () => {
        const state = getChatMembersState(chat, false, { pFlags: { participants_hidden: true } }, 200);
        expect(state).toEqual({
            titleKey: 'GroupMembers',
            canAddMembers: true,
            canHideMembers: true,
            participantsHidden: true
        });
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
});
