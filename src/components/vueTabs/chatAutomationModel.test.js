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
import { CHAT_AUTOMATION_RIGHT_GROUPS, createChatAutomationController } from '@components/vueTabs/chatAutomationModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
function connectedBot(recipients) {
    return {
        _: 'connectedBot',
        bot_id: 42,
        recipients: recipients || {
            _: 'businessBotRecipients',
            pFlags: { exclude_selected: true }
        },
        rights: {
            _: 'businessBotRights',
            pFlags: { reply: true, read_messages: true }
        },
        date: 1,
        device: 'Chromium',
        location: 'Testland'
    };
}
function managers(overrides = {}) {
    return ((__m) => { mockBackend({business: {...__m.appBusinessManager}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({
        appBusinessManager: Object.assign({ searchBusinessBots: vi.fn().mockResolvedValue({ userIds: [77] }), updateConnectedBot: vi.fn().mockResolvedValue(undefined) }, overrides.appBusinessManager),
        appUsersManager: Object.assign({ getUser: vi.fn().mockResolvedValue({
                _: 'user',
                id: 42,
                username: 'automation_bot',
                pFlags: {}
            }) }, overrides.appUsersManager)
    });
}
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});
describe('chat automation controller', () => {
    it('keeps connected bot state and exposes recipient picker boundaries', () => {
        const controller = createChatAutomationController({
            connectedBot: connectedBot({
                _: 'businessBotRecipients',
                pFlags: { exclude_selected: true, contacts: true },
                users: [10],
                exclude_users: [20]
            }),
            managers: managers()
        });
        expect(controller.getSnapshot()).toMatchObject({
            botId: 42,
            excludeSelected: true,
            userIds: [10],
            excludedUserIds: [20],
            categories: { contacts: true }
        });
        expect(controller.getRecipientSectionKinds()).toEqual(['excluded']);
        expect(controller.getPickerOptions(true)).toMatchObject({
            excludeUsersOnly: true,
            selectedUserIds: [20],
            categoryKeys: []
        });
        controller.setRecipientMode(false);
        expect(controller.getRecipientSectionKinds()).toEqual(['included', 'excluded']);
        expect(controller.getSnapshot().rights).toMatchObject({ reply: true, read_messages: true });
        const picker = controller.getPickerOptions(false);
        controller.applyRecipientSelection(false, [(20).toPeerId(false), (30).toPeerId(false)], new Set(['contacts']));
        expect(picker.categoryKeys).toEqual(['newChats', 'contacts', 'nonContacts']);
        expect(controller.getSnapshot()).toMatchObject({
            userIds: [20, 30],
            excludedUserIds: [],
            categories: { contacts: true }
        });
        controller.dispose();
    });
    it('debounces bot search, selects a result, and cancels work on dispose', () => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        vi.useFakeTimers();
        const searchBusinessBots = vi.fn().mockResolvedValue({ userIds: [77] });
        const controller = createChatAutomationController({
            managers: managers(((__m) => { mockBackend({business: {...__m.appBusinessManager}}); return __m; })({ appBusinessManager: { searchBusinessBots, updateConnectedBot: vi.fn() } })),
            searchDelay: 25
        });
        const snapshots = [];
        controller.subscribe((snapshot) => snapshots.push(snapshot));
        controller.updateBotQuery('@preview_bot');
        yield vi.advanceTimersByTimeAsync(24);
        expect(searchBusinessBots).not.toHaveBeenCalled();
        yield vi.advanceTimersByTimeAsync(1);
        yield Promise.resolve();
        expect(searchBusinessBots).toHaveBeenCalledWith('@preview_bot');
        expect(controller.getSnapshot().searchResults).toEqual([77]);
        controller.selectBot(77);
        expect(controller.getSnapshot()).toMatchObject({ botId: 77, editingBotQuery: false });
        controller.updateBotQuery('stale');
        controller.dispose();
        yield vi.advanceTimersByTimeAsync(100);
        expect((_a = snapshots[snapshots.length - 1]) === null || _a === void 0 ? void 0 : _a.searchResults).toEqual([]);
    }));
    it('confirms grouped permissions atomically and preserves fixed rights', () => __awaiter(void 0, void 0, void 0, function* () {
        const controller = createChatAutomationController({
            connectedBot: connectedBot(),
            managers: managers()
        });
        const messages = CHAT_AUTOMATION_RIGHT_GROUPS[0];
        const confirm = vi.fn().mockResolvedValue(false);
        yield controller.toggleGroup(messages, confirm);
        expect(confirm).not.toHaveBeenCalled();
        expect(controller.getSnapshot().rights).toMatchObject({
            reply: true,
            read_messages: true,
            delete_sent_messages: true,
            delete_received_messages: true
        });
        yield controller.toggleRight('delete_sent_messages', true, confirm);
        expect(confirm).not.toHaveBeenCalled();
        yield controller.toggleRight('transfer_stars', true, confirm);
        expect(confirm).toHaveBeenCalledWith('ChatAutomation.StarsWarning');
        expect(controller.getSnapshot().rights.transfer_stars).toBe(false);
        confirm.mockResolvedValue(true);
        yield controller.toggleGroup(CHAT_AUTOMATION_RIGHT_GROUPS[2], confirm);
        expect(confirm).toHaveBeenCalledWith('ChatAutomation.GiftsAndStarsWarning');
        expect(controller.getSnapshot().rights.view_gifts).toBe(true);
        controller.dispose();
    }));
    it('saves through the business manager and retains dirty edits made mid-save', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolveSave;
        const firstSave = new Promise((resolve) => resolveSave = resolve);
        const updateConnectedBot = vi.fn()
            .mockImplementationOnce(() => firstSave)
            .mockResolvedValue(undefined);
        const controller = createChatAutomationController({
            connectedBot: connectedBot(),
            managers: managers(((__m) => { mockBackend({business: {...__m.appBusinessManager}}); return __m; })({ appBusinessManager: { searchBusinessBots: vi.fn(), updateConnectedBot } }))
        });
        yield controller.toggleRight('delete_sent_messages', true, vi.fn().mockResolvedValue(true));
        const savePromise = controller.save();
        yield Promise.resolve();
        yield controller.toggleRight('delete_received_messages', true, vi.fn().mockResolvedValue(true));
        resolveSave();
        yield expect(savePromise).resolves.toBe(false);
        expect(controller.hasChanges()).toBe(true);
        yield expect(controller.save()).resolves.toBe(true);
        expect(updateConnectedBot).toHaveBeenCalledTimes(2);
        expect(updateConnectedBot.mock.calls[1][0].rights.pFlags).toMatchObject({
            delete_sent_messages: true,
            delete_received_messages: true
        });
        controller.dispose();
    }));
    it('reports search and save failures without mutating the persisted draft', () => __awaiter(void 0, void 0, void 0, function* () {
        vi.useFakeTimers();
        const saveError = { type: 'CONNECTED_BOT_CHANGED' };
        const onSaveError = vi.fn();
        const controller = createChatAutomationController({
            connectedBot: connectedBot(),
            managers: managers(((__m) => { mockBackend({business: {...__m.appBusinessManager}}); return __m; })({
                appBusinessManager: {
                    searchBusinessBots: vi.fn().mockRejectedValue(new Error('offline')),
                    updateConnectedBot: vi.fn().mockRejectedValue(saveError)
                }
            })),
            searchDelay: 1,
            onSaveError
        });
        controller.removeBot();
        controller.updateBotQuery('missing_bot');
        yield vi.advanceTimersByTimeAsync(1);
        expect(controller.getSnapshot()).toMatchObject({
            searching: false,
            searchFailed: true,
            searchFinished: true
        });
        controller.selectBot(77);
        yield expect(controller.save()).rejects.toBe(saveError);
        expect(onSaveError).toHaveBeenCalledWith(saveError);
        expect(controller.hasChanges()).toBe(true);
        controller.dispose();
    }));
});
