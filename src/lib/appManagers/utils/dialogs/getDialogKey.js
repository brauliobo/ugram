import { isDialog, isForumTopic, isSavedDialog } from '@appManagers/utils/dialogs/isDialog';
export default function getDialogKey(dialog) {
    let key;
    if (isDialog(dialog)) {
        key = dialog.peerId;
    }
    else if (isForumTopic(dialog)) {
        key = dialog.id;
    }
    else if (isSavedDialog(dialog)) {
        key = dialog.savedPeerId;
    }
    return key;
}
