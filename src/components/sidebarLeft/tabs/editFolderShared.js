import rootScope from '@lib/rootScope';
import lottieLoader from '@lib/lottie/lottieLoader';
import confirmationPopup from '@components/confirmationPopup';
import PopupElement from '@components/popups';
import PopupSharedFolderInvite from '@components/popups/sharedFolderInvite';
import backend from '@backend';
import {FolderKind} from '@backend/model';

export function getEditFolderInitArgs() {
  return {
    animationData: lottieLoader.loadAnimationFromURLManually('Folders_2')
  };
}

export async function deleteFolder(filterId) {
  const filter = await backend.dialogs.getFilter(filterId);
  if(backend.model.dialog.folderKind(filter) === FolderKind.CHATLIST && !backend.model.dialog.hasFolderMyInvites(filter)) {
    PopupElement.createPopup(PopupSharedFolderInvite, {
      filter,
      deleting: true
    });
    return;
  }
  await confirmationPopup({
    titleLangKey: 'ChatList.Filter.Confirm.Remove.Header',
    descriptionLangKey: backend.model.dialog.hasFolderMyInvites(filter) ? 'RemoveSharedFolder' : 'ChatList.Filter.Confirm.Remove.Text',
    button: {
      langKey: 'Delete',
      isDanger: true
    }
  });
  return backend.folders.update({folder: backend.model.input.dialogFilter({id: filterId}), remove: true});
}
