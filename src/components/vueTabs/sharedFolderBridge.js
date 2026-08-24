var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import appDialogsManager from '@lib/appDialogsManager';
import AppSelectPeers from '@components/appSelectPeers';
import SettingSection from '@components/settingSection';
import { InviteLink } from '@components/sidebarLeft/tabs/inviteLink';
import getChatMembersString from '@components/wrappers/getChatMembersString';
import wrapFolderTitle from '@components/wrappers/folderTitle';
import shake from '@helpers/dom/shake';
import { toastNew } from '@components/toast';
export function createSharedFolderLegacyBridge(options) {
    return {
        createSelector(selectorOptions) {
            return new AppSelectPeers({
                middleware: selectorOptions.middleware,
                appendTo: selectorOptions.appendTo,
                onChange: selectorOptions.onChange,
                peerType: [],
                renderResultsFunc: selectorOptions.renderResultsFunc,
                sectionNameLangPackKey: selectorOptions.sectionName,
                sectionCaption: selectorOptions.sectionCaption,
                managers: selectorOptions.managers,
                noSearch: true,
                multiSelect: true
            });
        },
        renderDialog(_a) {
            return __awaiter(this, arguments, void 0, function* ({ peerId, container, middleware, selected, checkbox }) {
                const dialogElement = appDialogsManager.addDialogNew({
                    peerId,
                    container,
                    rippleEnabled: true,
                    avatarSize: 'abitbigger',
                    meAsSaved: false,
                    wrapOptions: { middleware }
                });
                dialogElement.container.dialogElement = dialogElement;
                dialogElement.dom.containerEl.append(checkbox);
                return {
                    container: dialogElement.container,
                    subtitle: dialogElement.dom.lastMessageSpan
                };
            });
        },
        createInviteLink({ url, listenerSetter, onDelete }) {
            const section = new SettingSection({ name: 'InviteLink' });
            const inviteLink = new InviteLink({
                buttons: [{
                        icon: 'copy',
                        text: 'CopyLink',
                        onClick: () => inviteLink.copyLink()
                    }, {
                        icon: 'delete',
                        className: 'danger',
                        text: 'DeleteLink',
                        onClick: () => void onDelete()
                    }],
                listenerSetter,
                url
            });
            section.content.append(inviteLink.container);
            return section.container;
        },
        renderFolderTitle(title, middleware) {
            return wrapFolderTitle(title, middleware);
        },
        renderChatMembers(chat, managers) {
            return getChatMembersString(chat.id, managers, chat);
        },
        rejectSelection(element, peer) {
            var _a;
            if (peer._ === 'user') {
                toastNew({ langPackKey: 'SharedFolder.Toast.NoPrivate' });
            }
            else {
                const langPackKey = ((_a = peer.pFlags) === null || _a === void 0 ? void 0 : _a.broadcast) ? 'SharedFolder.Toast.NoAdminChannel' : 'SharedFolder.Toast.NoAdminGroup';
                toastNew({ langPackKey });
            }
            shake(element);
        }
    };
}
