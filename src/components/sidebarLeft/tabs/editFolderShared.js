import rootScope from '@lib/rootScope';
import lottieLoader from '@lib/lottie/lottieLoader';
import confirmationPopup from '@components/confirmationPopup';
import PopupElement from '@components/popups';
import PopupSharedFolderInvite from '@components/popups/sharedFolderInvite';
import backend from '@backend';
export function getEditFolderInitArgs() {
    return {
        animationData: lottieLoader.loadAnimationFromURLManually('Folders_2')
    };
}
export async function deleteFolder(filterId) {
        const filter = await backend.dialogs.getFilter(filterId);
        if ((filter === null || filter === void 0 ? void 0 : filter._) === 'dialogFilterChatlist' && !filter.pFlags.has_my_invites) {
            PopupElement.createPopup(PopupSharedFolderInvite, {
                filter,
                deleting: true
            });
            return;
        }
        await confirmationPopup({
            titleLangKey: 'ChatList.Filter.Confirm.Remove.Header',
            descriptionLangKey: filter.pFlags.has_my_invites ? 'RemoveSharedFolder' : 'ChatList.Filter.Confirm.Remove.Text',
            button: {
                langKey: 'Delete',
                isDanger: true
            }
        });
        return backend.dialogs.updateDialogFilter({
            _: 'dialogFilter',
            id: filterId
        }, true);
    }
