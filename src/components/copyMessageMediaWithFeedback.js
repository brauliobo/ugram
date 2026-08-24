import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import { setButtonMenuItemLoading } from '@components/buttonMenu';
import { toastNew } from '@components/toast';
import copyMediaToClipboard from '@helpers/copyMediaToClipboard';
import contextMenuController from '@helpers/contextMenuController';
export default function copyMessageMediaWithFeedback(options) {
    const { message, button, index, cleanup } = options;
    const media = getMediaFromMessage(message, true, index);
    const buttonElement = button.element;
    setButtonMenuItemLoading(button, true, buttonElement);
    copyMediaToClipboard(media).then(() => {
        var _a;
        toastNew({ langPackKey: 'MediaCopied' });
        if ((_a = buttonElement === null || buttonElement === void 0 ? void 0 : buttonElement.closest('.btn-menu')) === null || _a === void 0 ? void 0 : _a.classList.contains('active')) {
            contextMenuController.close();
        }
    }).catch((error) => {
        console.error('media copy failed', error);
        toastNew({ langPackKey: 'MediaCopyFailed' });
    }).finally(() => {
        cleanup === null || cleanup === void 0 ? void 0 : cleanup();
        setButtonMenuItemLoading(button, false, buttonElement);
    });
}
