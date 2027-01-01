var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { afterEach, describe, expect, it, vi } from 'vitest';
import PrivacySectionController from '@components/privacySectionModel';
import PrivacyType from '@appManagers/utils/privacy/privacyType';
import { PrivacyKeyKind } from '@backend/model';
import {mockBackend} from '@/tests/helpers/mockBackend';
function createManager(rules = [{ _: 'privacyValueAllowContacts' }]) {
    const getPrivacy = vi.fn(() => __awaiter(this, void 0, void 0, function* () { return rules; }));
    const setPrivacy = vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; }));
    const getUserInput = vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({}); }));
    mockBackend({
        privacy: {getPrivacy, setPrivacy},
        users: {resolveUserRef: getUserInput}
    });
    return {getPrivacy, setPrivacy, getUserInput};
}
function createPremiumSource(initial = false) {
    let premium = initial;
    const listeners = new Set();
    const source = {
        get: () => premium,
        subscribe: (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        set: (value) => {
            premium = value;
            listeners.forEach((listener) => listener(value));
        }
    };
    return source;
}
function createPeerId(isChat, id) {
    return {
        isAnyChat: () => isChat,
        toChatId: () => id
    };
}
afterEach(() => {
    vi.restoreAllMocks();
});
describe('PrivacySectionController', () => {
    it('loads, summarizes, and saves privacy choices with exceptions', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = createManager();
        const controller = new PrivacySectionController({
            title: 'Privacy.Bio',
            inputKey: PrivacyKeyKind.ABOUT,
            captions: ['Nobody caption', 'Contacts caption', 'Everybody caption'],
            managers,
            allowMiniApps: true
        });
        const userPeerId = createPeerId(false, 10);
        const chatPeerId = createPeerId(true, 20);
        yield controller.ready;
        expect(controller.type).toBe(PrivacyType.Contacts);
        expect(controller.getSnapshot().caption).toBe('Contacts caption');
        controller.setExceptionSelection('allow', [userPeerId, chatPeerId], new Set(['miniapps']));
        controller.setExceptionSelection('disallow', [userPeerId]);
        expect(controller.getSnapshot().exceptions.allow.summary).toEqual([
            { key: 'Users', args: [1] },
            { key: 'Chats', args: [1] },
            { key: 'PrivacyMiniApps' }
        ]);
        expect(controller.getSnapshot().exceptions.disallow.summary).toEqual([{ key: 'Users', args: [1] }]);
        yield controller.destroy();
        yield controller.destroy();
        expect(managers.setPrivacy).toHaveBeenCalledOnce();
        expect(managers.setPrivacy).toHaveBeenCalledWith(PrivacyKeyKind.ABOUT, expect.arrayContaining([
            { _: 'inputPrivacyValueAllowContacts' },
            { _: 'inputPrivacyValueAllowChatParticipants', chats: [20] },
            { _: 'inputPrivacyValueAllowBots' },
            { _: 'inputPrivacyValueDisallowUsers', users: [{}] }
        ]));
    }));
    it('locks premium-only settings and restores the saved type on premium changes', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = createManager();
        const premium = createPremiumSource();
        const controller = new PrivacySectionController({
            title: 'PrivacyVoiceMessagesTitle',
            inputKey: PrivacyKeyKind.VOICE_MESSAGES,
            captions: ['Nobody caption', 'Contacts caption', 'Everybody caption'],
            premiumOnly: true,
            premiumCaption: 'Premium caption',
            premium,
            managers
        });
        yield controller.ready;
        expect(controller.type).toBe(PrivacyType.Everybody);
        expect(controller.getSnapshot()).toMatchObject({
            locked: true,
            caption: 'Premium caption',
            showExceptions: false
        });
        expect(controller.setType(PrivacyType.Contacts)).toBe(false);
        premium.set(true);
        expect(controller.getSnapshot()).toMatchObject({
            type: PrivacyType.Contacts,
            locked: false,
            caption: 'Contacts caption',
            showExceptions: true
        });
        premium.set(false);
        expect(controller.getSnapshot()).toMatchObject({
            type: PrivacyType.Everybody,
            locked: true,
            caption: 'Premium caption'
        });
        yield controller.destroy();
        expect(managers.setPrivacy).not.toHaveBeenCalled();
        premium.set(true);
        expect(controller.getSnapshot().type).toBe(PrivacyType.Everybody);
    }));
    it('builds deep-equal privacy payloads for Everybody, Contacts, and Nobody with exceptions', () => __awaiter(void 0, void 0, void 0, function* () {
        const userRefA = { _: 'inputUser', user_id: 10, access_hash: '100' };
        const userRefB = { _: 'inputUser', user_id: 11, access_hash: '110' };
        const resolvedById = new Map([[10, userRefA], [11, userRefB]]);
        const getUserInput = vi.fn((peerId) => __awaiter(this, void 0, void 0, function* () {
            return resolvedById.get(peerId.toChatId()) || {};
        }));
        const setPrivacy = vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; }));
        mockBackend({
            privacy: {
                getPrivacy: vi.fn(() => __awaiter(this, void 0, void 0, function* () {
                    return [
                        { _: 'privacyValueDisallowAll' },
                        { _: 'privacyValueAllowUsers', users: [10] },
                        { _: 'privacyValueAllowChatParticipants', chats: [20] },
                        { _: 'privacyValueAllowBots' }
                    ];
                })),
                setPrivacy
            },
            users: { resolveUserRef: getUserInput }
        });
        const controller = new PrivacySectionController({
            title: 'Privacy.Bio',
            inputKey: PrivacyKeyKind.ABOUT,
            allowMiniApps: true
        });
        yield controller.ready;
        expect(controller.type).toBe(PrivacyType.Nobody);
        expect(controller.getExceptionSelection('allow').extras.has('miniapps')).toBe(true);
        controller.setExceptionSelection('allow', [createPeerId(false, 10), createPeerId(true, 20)], new Set(['miniapps']));
        controller.setExceptionSelection('disallow', [createPeerId(false, 11), createPeerId(true, 21)], new Set(['miniapps']));
        yield controller.destroy();
        expect(setPrivacy).toHaveBeenCalledWith(PrivacyKeyKind.ABOUT, [
            { _: 'inputPrivacyValueDisallowAll' },
            { _: 'inputPrivacyValueAllowChatParticipants', chats: [20] },
            { _: 'inputPrivacyValueAllowUsers', users: [userRefA] },
            { _: 'inputPrivacyValueAllowBots' }
        ]);
        setPrivacy.mockClear();
        const everybodyController = new PrivacySectionController({
            title: 'Privacy.Bio',
            inputKey: PrivacyKeyKind.ABOUT,
            allowMiniApps: true
        });
        yield everybodyController.ready;
        everybodyController.setType(PrivacyType.Everybody);
        everybodyController.setExceptionSelection('disallow', [createPeerId(false, 11), createPeerId(true, 21)], new Set(['miniapps']));
        yield everybodyController.destroy();
        expect(setPrivacy).toHaveBeenCalledWith(PrivacyKeyKind.ABOUT, [
            { _: 'inputPrivacyValueAllowAll' },
            { _: 'inputPrivacyValueDisallowChatParticipants', chats: [21] },
            { _: 'inputPrivacyValueDisallowUsers', users: [userRefB] },
            { _: 'inputPrivacyValueDisallowBots' }
        ]);
    }));
});
