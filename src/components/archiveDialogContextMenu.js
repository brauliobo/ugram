var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import anchorCallback from '@helpers/dom/anchorCallback';
import createContextMenu from '@helpers/dom/createContextMenu';
import findUpTag from '@helpers/dom/findUpTag';
import noop from '@helpers/noop';
import { FOLDER_ID_ARCHIVE } from '@lib/appManagers/constants';
import { i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import { useAppSettings } from '@helpers/solid/appSettings';
import { archiveDialogTagName } from './archiveDialog';
import confirmationPopup from './confirmationPopup';
import createFeatureDetailsIconSticker from './featureDetailsIconSticker';
import showFeatureDetailsPopup from './popups/featureDetails';
import appSidebarLeft from './sidebarLeft';
import { AppArchiveSettingsTab } from './solidJsTabs/tabs';
const showConfirmationWhenAbove = 1000;
export const createArchiveDialogContextMenu = ({ element }) => {
    let dialogElement;
    createContextMenu({
        listenTo: element,
        buttons: getArchiveContextMenuButtons(),
        onOpen: (_, li) => __awaiter(void 0, void 0, void 0, function* () {
            dialogElement = li;
            li.classList.add('menu-open');
        }),
        onClose: () => {
            dialogElement.classList.remove('menu-open');
        },
        findElement: (e) => {
            return findUpTag(e.target, archiveDialogTagName);
        }
    });
};
export const getArchiveContextMenuButtons = () => {
    const [appSettings, setAppSettings] = useAppSettings();
    const markAllAsRead = createMarkAllAsReadHandler();
    return [
        {
            icon: 'movetomenu',
            text: 'Archive.HideFromChatList',
            onClick: () => {
                setAppSettings('showArchiveInChatList', false);
            },
            verify: () => appSettings.showArchiveInChatList
        }, {
            icon: 'movetochats',
            text: 'Archive.ShowInChatList',
            onClick: () => {
                setAppSettings('showArchiveInChatList', true);
            },
            verify: () => !appSettings.showArchiveInChatList
        },
        {
            icon: 'readchats',
            text: 'MarkAllAsRead',
            onClick: () => __awaiter(void 0, void 0, void 0, function* () {
                const unreadCount = yield getUnreadCount();
                if (unreadCount > showConfirmationWhenAbove) {
                    confirmationPopup({
                        titleLangKey: 'Archive.MarkAllAsRead.ConfirmationTitle',
                        descriptionLangKey: 'Archive.MarkAllAsRead.ConfirmationDescription',
                        button: {
                            langKey: 'Confirm'
                        }
                    }).then(() => {
                        markAllAsRead();
                    }, noop);
                }
                else {
                    markAllAsRead();
                }
            }),
            verify: () => __awaiter(void 0, void 0, void 0, function* () { return !markAllAsRead.isLoading() && ((yield getUnreadCount()) > 0); })
        },
        {
            icon: 'tools',
            text: 'ArchiveSettings',
            onClick: () => {
                appSidebarLeft.createTab(AppArchiveSettingsTab).open();
            }
        },
        {
            icon: 'help',
            text: 'ArchiveFeatureDetails.MenuOption',
            onClick: () => {
                openFeatureDetails();
            }
        }
    ];
};
function createMarkAllAsReadHandler() {
    let isLoading = false;
    const markAllAsRead = () => __awaiter(this, void 0, void 0, function* () {
        try {
            isLoading = true;
            rootScope.managers.dialogsStorage.markFolderAsRead(FOLDER_ID_ARCHIVE, true);
        }
        finally {
            isLoading = false;
        }
    });
    markAllAsRead.isLoading = () => isLoading;
    return markAllAsRead;
}
;
function getUnreadCount() {
    return __awaiter(this, void 0, void 0, function* () {
        const { unreadCount } = yield rootScope.managers.dialogsStorage
            .getFolderUnreadCount(FOLDER_ID_ARCHIVE, true);
        return unreadCount;
    });
}
;
function openFeatureDetails() {
    const close = showFeatureDetailsPopup({
        title: i18n('ArchiveFeatureDetails.Title'),
        subtitle: i18n('ArchiveFeatureDetails.Subtitle', [anchorCallback(() => {
                close();
                appSidebarLeft.createTab(AppArchiveSettingsTab).open();
            })]),
        rows: [
            {
                icon: 'archive',
                title: i18n('ArchiveFeatureDetails.HowTo.Title'),
                subtitle: i18n('ArchiveFeatureDetails.HowTo.Subtitle', [i18n('Archive'), i18n('Unarchive')])
            },
            {
                icon: 'eyecross_outline',
                title: i18n('ArchiveFeatureDetails.Hide.Title'),
                subtitle: i18n('ArchiveFeatureDetails.Hide.Subtitle', [i18n('Archive.HideFromChatList')])
            },
            {
                icon: 'story',
                title: i18n('ArchiveFeatureDetails.Stories.Title'),
                subtitle: i18n('ArchiveFeatureDetails.Stories.Subtitle')
            }
        ],
        buttons: [
            {
                text: i18n('ArchiveFeatureDetails.Button')
            }
        ],
        sticker: {
            element: createFeatureDetailsIconSticker('archive_filled', 'background-gradient-archive')
        }
    });
}
