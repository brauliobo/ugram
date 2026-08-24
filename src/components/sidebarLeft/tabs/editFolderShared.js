var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import rootScope from '@lib/rootScope';
import lottieLoader from '@lib/lottie/lottieLoader';
import confirmationPopup from '@components/confirmationPopup';
import PopupElement from '@components/popups';
import PopupSharedFolderInvite from '@components/popups/sharedFolderInvite';
export function getEditFolderInitArgs() {
    return {
        animationData: lottieLoader.loadAnimationFromURLManually('Folders_2')
    };
}
export function deleteFolder(filterId) {
    return __awaiter(this, void 0, void 0, function* () {
        const filter = yield rootScope.managers.filtersStorage.getFilter(filterId);
        if ((filter === null || filter === void 0 ? void 0 : filter._) === 'dialogFilterChatlist' && !filter.pFlags.has_my_invites) {
            PopupElement.createPopup(PopupSharedFolderInvite, {
                filter,
                deleting: true
            });
            return;
        }
        yield confirmationPopup({
            titleLangKey: 'ChatList.Filter.Confirm.Remove.Header',
            descriptionLangKey: filter.pFlags.has_my_invites ? 'RemoveSharedFolder' : 'ChatList.Filter.Confirm.Remove.Text',
            button: {
                langKey: 'Delete',
                isDanger: true
            }
        });
        return rootScope.managers.filtersStorage.updateDialogFilter({
            _: 'dialogFilter',
            id: filterId
        }, true);
    });
}
