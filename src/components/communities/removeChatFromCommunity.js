var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import confirmationPopup from '@components/confirmationPopup';
import { toastNew } from '@components/toast';
import getPeerTitle from '@components/wrappers/getPeerTitle';
/**
 * Unlinks a chat from a Community, asking first. Shared by every place that offers it —
 * the chat-list context menu and the Community settings list — so the wording, the toast
 * and the error handling can't drift apart.
 *
 * Returns whether the chat was actually removed (false when the user backed out).
 */
export default function removeChatFromCommunityWithConfirmation(options) {
    return __awaiter(this, void 0, void 0, function* () {
        const { communityId, peerId, managers } = options;
        const title = yield getPeerTitle({ peerId, plainText: true });
        try {
            yield confirmationPopup({
                titleLangKey: 'Community.RemoveChat',
                descriptionLangKey: 'Community.RemoveChatConfirm',
                descriptionLangArgs: [title],
                button: {
                    langKey: 'Remove',
                    isDanger: true
                }
            });
        }
        catch (_a) {
            return false;
        }
        try {
            yield managers.appCommunitiesManager.togglePeerLink({
                communityId,
                peerId,
                action: 'deleted'
            });
            toastNew({ langPackKey: 'Community.ChatRemoved' });
            return true;
        }
        catch (error) {
            console.error('remove chat from community error', error);
            toastNew({ langPackKey: 'Error.AnError' });
            return false;
        }
    });
}
