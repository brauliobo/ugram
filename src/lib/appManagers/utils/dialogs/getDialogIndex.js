import getDialogIndexKey from '@/backends/shared/dialogs/getDialogIndexKey';
export default function getDialogIndex(dialog, indexKey = getDialogIndexKey(dialog === null || dialog === void 0 ? void 0 : dialog.folder_id)) {
    return dialog === null || dialog === void 0 ? void 0 : dialog[indexKey];
}
