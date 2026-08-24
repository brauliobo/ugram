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
vi.mock('@/vue/adapters', () => ({
    createManagerAccess: vi.fn()
}));
import { GiftsPrivacyController, LastSeenPrivacyController } from '@components/vueTabs/privacyGlobalSettingsController';
function createManager(rules = [{ _: 'privacyValueAllowContacts' }]) {
    const manager = {
        getPrivacy: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return rules; })),
        setPrivacy: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; })),
        getUserInput: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({}); })),
        setGlobalPrivacySettings: vi.fn((settings) => __awaiter(this, void 0, void 0, function* () { return settings; }))
    };
    return manager;
}
function createTabCallback() {
    return vi.fn();
}
const globalPrivacy = {
    _: 'globalPrivacySettings',
    pFlags: {}
};
afterEach(() => {
    vi.restoreAllMocks();
});
describe('privacy global settings controllers', () => {
    it('saves the last-seen privacy section and global read-time setting on close', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = createManager();
        const onPrivacySaved = createTabCallback();
        const controller = new LastSeenPrivacyController({
            globalPrivacy,
            managers,
            premium: false,
            onPrivacySaved
        });
        yield controller.section.ready;
        controller.draft.hideReadTime = true;
        yield controller.destroy();
        yield controller.destroy();
        expect(managers.setPrivacy).toHaveBeenCalledOnce();
        expect(managers.setGlobalPrivacySettings).toHaveBeenCalledWith(expect.objectContaining({
            pFlags: expect.objectContaining({ hide_read_marks: true })
        }));
        expect(onPrivacySaved).toHaveBeenCalledOnce();
        yield expect(onPrivacySaved.mock.calls[0][0]).resolves.toMatchObject({
            pFlags: expect.objectContaining({ hide_read_marks: true })
        });
    }));
    it('gates gift changes for non-premium users and saves all premium flags', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = createManager();
        const onPrivacySaved = createTabCallback();
        const controller = new GiftsPrivacyController({
            globalPrivacy,
            managers,
            premium: false,
            onPrivacySaved
        });
        expect(controller.setGiftType('disallow_limited_stargifts', false)).toBe(false);
        expect(controller.setShowGiftsButton(true)).toBe(false);
        controller.setPremium(true);
        expect(controller.setGiftType('disallow_limited_stargifts', false)).toBe(true);
        expect(controller.setShowGiftsButton(true)).toBe(true);
        yield controller.destroy();
        expect(managers.setGlobalPrivacySettings).toHaveBeenCalledWith(expect.objectContaining({
            pFlags: expect.objectContaining({ display_gifts_button: true }),
            disallowed_gifts: expect.objectContaining({
                pFlags: expect.objectContaining({ disallow_limited_stargifts: true })
            })
        }));
        expect(onPrivacySaved).toHaveBeenCalledOnce();
    }));
});
