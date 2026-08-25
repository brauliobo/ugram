import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
const useIsConfirmationNeededOnClose = ({ descriptionLangKey, hasChanges, saveAllSettings, waitForSave }) => {
    const { confirmationPopup } = useHotReloadGuard();
    return async () => {
        if (!hasChanges())
            return;
        const saveButton = {
            langKey: 'Save'
        };
        try {
            await confirmationPopup({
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
            await saveAllSettings();
        }
        else {
            saveAllSettings();
        }
        return true;
    };
};
export default useIsConfirmationNeededOnClose;
