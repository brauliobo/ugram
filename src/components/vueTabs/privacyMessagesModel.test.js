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
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMessagesPrivacyDraft, createMessagesPrivacyRules, getAllowedMessagesPeerIds, getCurrentMessagesPrivacyOption, getStarsRangeState, MessagesPrivacyController, MessagesPrivacyOption, totalStars, totalUnits } from '@components/vueTabs/privacyMessagesModel';
const userPeerId = 11..toPeerId();
const chatPeerId = 42..toPeerId(true);
const globalPrivacy = {
    _: 'globalPrivacySettings',
    pFlags: {},
    noncontact_peers_paid_stars: 250
};
const privacyRules = [{
        _: 'privacyValueAllowUsers',
        users: [11]
    }, {
        _: 'privacyValueAllowChatParticipants',
        chats: [42]
    }];
function createManagers() {
    const savedGlobals = [];
    const savedRules = [];
    const managers = {
        getPrivacy: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return privacyRules; })),
        getGlobalPrivacySettings: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return globalPrivacy; })),
        setGlobalPrivacySettings: vi.fn((settings) => __awaiter(this, void 0, void 0, function* () {
            savedGlobals.push(settings);
            return settings;
        })),
        setPrivacy: vi.fn((_inputKey, rules) => __awaiter(this, void 0, void 0, function* () {
            savedRules.push(rules);
        })),
        getUserInput: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({}); }))
    };
    return { managers, savedGlobals, savedRules };
}
afterEach(() => {
    vi.restoreAllMocks();
});
describe('privacy messages model', () => {
    it('maps paid settings, peer exceptions, and the non-linear Stars range', () => {
        expect(getCurrentMessagesPrivacyOption(globalPrivacy, true)).toBe(MessagesPrivacyOption.Paid);
        expect(getCurrentMessagesPrivacyOption(globalPrivacy, false)).toBe(MessagesPrivacyOption.Everybody);
        expect(getAllowedMessagesPeerIds(privacyRules)).toEqual([userPeerId, chatPeerId]);
        expect(createMessagesPrivacyDraft(globalPrivacy, privacyRules, true)).toEqual({
            option: MessagesPrivacyOption.Paid,
            stars: 250,
            chosenPeers: [userPeerId, chatPeerId]
        });
        expect(totalUnits).toBe(106);
        expect(totalStars).toBe(10000);
        expect(getStarsRangeState(250)).toEqual({ min: 1, units: 46, normalized: 45 / 105 });
    });
    it('builds the default, chat, and user privacy rules through manager input conversion', () => __awaiter(void 0, void 0, void 0, function* () {
        const getUserInput = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return ({}); }));
        const rules = yield createMessagesPrivacyRules([userPeerId, chatPeerId], getUserInput);
        expect(getUserInput).toHaveBeenCalledWith(11);
        expect(rules).toEqual([
            { _: 'inputPrivacyValueAllowContacts' },
            { _: 'inputPrivacyValueAllowChatParticipants', chats: [42] },
            { _: 'inputPrivacyValueAllowUsers', users: [{}] }
        ]);
    }));
    it('gates premium options and saves global settings plus paid exceptions once', () => __awaiter(void 0, void 0, void 0, function* () {
        const { managers, savedGlobals, savedRules } = createManagers();
        const onSaved = vi.fn();
        const close = vi.fn();
        const controller = new MessagesPrivacyController({
            managers,
            isPremium: true,
            onSaved,
            close
        });
        yield controller.ready;
        expect(controller.getSnapshot().hasChanges).toBe(false);
        controller.setChosenPeers([userPeerId]);
        controller.setStars(500);
        expect(controller.getSnapshot().hasChanges).toBe(true);
        yield controller.save();
        expect(managers.setGlobalPrivacySettings).toHaveBeenCalledWith(expect.objectContaining({
            noncontact_peers_paid_stars: 500
        }));
        expect(savedGlobals).toHaveLength(1);
        expect(savedRules).toHaveLength(1);
        expect(onSaved).toHaveBeenCalledOnce();
        yield expect(onSaved.mock.calls[0][0]).resolves.toMatchObject({
            noncontact_peers_paid_stars: 500
        });
        expect(close).toHaveBeenCalledOnce();
        const nonPremiumController = new MessagesPrivacyController({
            managers,
            isPremium: false,
            onSaved: vi.fn(),
            close: vi.fn()
        });
        yield nonPremiumController.ready;
        expect(nonPremiumController.setOption(MessagesPrivacyOption.Paid)).toBe(false);
        expect(nonPremiumController.setOption(MessagesPrivacyOption.ContactsAndPremium)).toBe(false);
        nonPremiumController.destroy();
        controller.destroy();
    }));
});
