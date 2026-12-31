import {FOLDER_ID_ALL, REAL_FOLDERS} from '@appManagers/constants';
import createContextMenu from '@helpers/dom/createContextMenu';
import findUpClassName from '@helpers/dom/findUpClassName';
import useChatListUnreadOnly from '@stores/chatListUnreadOnly';
import backend from '@backend';
export default function createFolderContextMenu({appSidebarLeft, appDialogsManager, AppChatFoldersTab: _AppChatFoldersTab, AppEditFolderTab: _AppEditFolderTab, managers, className, listenTo}) {
    async function openSettingsForFilter(filterId) {
        if (REAL_FOLDERS.has(filterId))
            return;
        const filter = await backend.dialogs.getFilter(filterId);
        appSidebarLeft.closeTabsBefore(() => {
            appSidebarLeft.createTab(_AppEditFolderTab).open(Object.assign(Object.assign({}, _AppEditFolderTab.getInitArgs()), { initFilter: filter }));
        });
    }
    const [unreadOnly] = useChatListUnreadOnly();
    // * the folder is on screen with its unread chats only - any other one opens with them
    const showsUnreadOnly = () => unreadOnly() && clickFilterId === appDialogsManager.filterId;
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
                icon: 'unread',
                text: 'ChatList.ShowUnreadOnly',
                onClick: () => {
                    appDialogsManager.setUnreadOnly(true, clickFilterId);
                },
                verify: () => !showsUnreadOnly()
            }, {
                icon: 'unread',
                text: 'ChatList.ShowAllChats',
                onClick: () => {
                    appDialogsManager.setUnreadOnly(false);
                },
                verify: showsUnreadOnly
            }, {
                icon: 'readchats',
                text: 'MarkAllAsRead',
                onClick: () => {
                    backend.dialogs.markFolderAsRead(clickFilterId);
                },
                verify: async () => { return !!(await backend.dialogs.getFolderUnreadCount(clickFilterId)).unreadCount; }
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
