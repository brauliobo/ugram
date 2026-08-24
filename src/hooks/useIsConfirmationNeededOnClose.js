var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
const useIsConfirmationNeededOnClose = ({ descriptionLangKey, hasChanges, saveAllSettings, waitForSave }) => {
    const { confirmationPopup } = useHotReloadGuard();
    return () => __awaiter(void 0, void 0, void 0, function* () {
        if (!hasChanges())
            return;
        const saveButton = {
            langKey: 'Save'
        };
        try {
            yield confirmationPopup({
                titleLangKey: 'UnsavedChanges',
                descriptionLangKey,
                button: saveButton,
                buttons: [
                    saveButton,
                    { isCancel: true, langKey: 'Discard' }
                ],
                rejectWithReason: true
            });
        }
        catch (_reason) {
            const reason = _reason;
            if (reason === 'closed')
                throw new Error();
            return;
        }
        if (waitForSave) {
            yield saveAllSettings();
        }
        else {
            saveAllSettings();
        }
        return true;
    });
};
export default useIsConfirmationNeededOnClose;
