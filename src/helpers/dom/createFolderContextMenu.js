var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { FOLDER_ID_ALL, REAL_FOLDERS } from '@appManagers/constants';
import createContextMenu from '@helpers/dom/createContextMenu';
import findUpClassName from '@helpers/dom/findUpClassName';
export default function createFolderContextMenu({ appSidebarLeft, AppChatFoldersTab: _AppChatFoldersTab, AppEditFolderTab: _AppEditFolderTab, managers, className, listenTo }) {
    function openSettingsForFilter(filterId) {
        return __awaiter(this, void 0, void 0, function* () {
            if (REAL_FOLDERS.has(filterId))
                return;
            const filter = yield managers.filtersStorage.getFilter(filterId);
            appSidebarLeft.closeTabsBefore(() => {
                appSidebarLeft.createTab(_AppEditFolderTab).open(Object.assign(Object.assign({}, _AppEditFolderTab.getInitArgs()), { initFilter: filter }));
            });
        });
    }
    let clickFilterId;
    const { destroy } = createContextMenu({
        buttons: [{
                icon: 'edit',
                text: 'FilterEdit',
                onClick: () => {
                    openSettingsForFilter(clickFilterId);
                },
                verify: () => clickFilterId !== FOLDER_ID_ALL
            }, {
                icon: 'edit',
                text: 'FilterEditAll',
                onClick: () => {
                    appSidebarLeft.closeTabsBefore(() => {
                        appSidebarLeft.createTab(_AppChatFoldersTab).open(_AppChatFoldersTab.getInitArgs());
                    });
                },
                verify: () => clickFilterId === FOLDER_ID_ALL
            }, {
                icon: 'readchats',
                text: 'MarkAllAsRead',
                onClick: () => {
                    managers.dialogsStorage.markFolderAsRead(clickFilterId);
                },
                verify: () => __awaiter(this, void 0, void 0, function* () { return !!(yield managers.dialogsStorage.getFolderUnreadCount(clickFilterId)).unreadCount; })
            }, {
                icon: 'delete',
                className: 'danger',
                text: 'Delete',
                onClick: () => {
                    _AppEditFolderTab.deleteFolder(clickFilterId);
                },
                verify: () => clickFilterId !== FOLDER_ID_ALL
            }],
        listenTo,
        findElement: (e) => findUpClassName(e.target, className),
        onOpen: (e, target) => {
            clickFilterId = +target.dataset.filterId;
        }
    });
    return { destroy, openSettingsForFilter };
}
