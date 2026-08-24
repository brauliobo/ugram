var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
const mocks = vi.hoisted(() => ({
    confirmationPopup: vi.fn()
}));
vi.mock('@lib/solidjs/hotReloadGuard', () => ({
    useHotReloadGuard: () => ({ confirmationPopup: mocks.confirmationPopup })
}));
import useIsConfirmationNeededOnClose from '@hooks/useIsConfirmationNeededOnClose';
describe('useIsConfirmationNeededOnClose', () => {
    beforeEach(() => {
        mocks.confirmationPopup.mockReset();
    });
    test('waits for saving and propagates a persistence failure', () => __awaiter(void 0, void 0, void 0, function* () {
        const error = new Error('save failed');
        mocks.confirmationPopup.mockResolvedValue(undefined);
        const saveAllSettings = vi.fn().mockRejectedValue(error);
        const confirmClose = useIsConfirmationNeededOnClose({
            descriptionLangKey: 'UnsavedChangesDescription.ChatAutomation',
            hasChanges: () => true,
            saveAllSettings,
            waitForSave: true
        });
        yield expect(confirmClose()).rejects.toBe(error);
        expect(saveAllSettings).toHaveBeenCalledOnce();
    }));
    test('does not resolve a confirmed close before deferred saving succeeds', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolveSave;
        mocks.confirmationPopup.mockResolvedValue(undefined);
        const saveAllSettings = vi.fn(() => new Promise((resolve) => resolveSave = resolve));
        const confirmClose = useIsConfirmationNeededOnClose({
            descriptionLangKey: 'UnsavedChangesDescription.ChatAutomation',
            hasChanges: () => true,
            saveAllSettings,
            waitForSave: true
        });
        let settled = false;
        const closing = confirmClose().finally(() => settled = true);
        yield Promise.resolve();
        expect(settled).toBe(false);
        resolveSave();
        yield expect(closing).resolves.toBe(true);
        expect(settled).toBe(true);
    }));
    test('allows discard without invoking save', () => __awaiter(void 0, void 0, void 0, function* () {
        mocks.confirmationPopup.mockRejectedValue('canceled');
        const saveAllSettings = vi.fn();
        const confirmClose = useIsConfirmationNeededOnClose({
            descriptionLangKey: 'UnsavedChangesDescription.ChatAutomation',
            hasChanges: () => true,
            saveAllSettings
        });
        yield expect(confirmClose()).resolves.toBeUndefined();
        expect(saveAllSettings).not.toHaveBeenCalled();
    }));
    test('rejects a close-button dismissal instead of treating it as discard', () => __awaiter(void 0, void 0, void 0, function* () {
        mocks.confirmationPopup.mockRejectedValue('closed');
        const saveAllSettings = vi.fn();
        const confirmClose = useIsConfirmationNeededOnClose({
            descriptionLangKey: 'UnsavedChangesDescription.ChatAutomation',
            hasChanges: () => true,
            saveAllSettings
        });
        yield expect(confirmClose()).rejects.toBeInstanceOf(Error);
        expect(saveAllSettings).not.toHaveBeenCalled();
    }));
});
