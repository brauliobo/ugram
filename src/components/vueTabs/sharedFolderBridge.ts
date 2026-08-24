import type {Chat} from '@layer';
import appDialogsManager from '@lib/appDialogsManager';
import AppSelectPeers from '@components/appSelectPeers';
import SettingSection from '@components/settingSection';
import {InviteLink} from '@components/sidebarLeft/tabs/inviteLink';
import getChatMembersString from '@components/wrappers/getChatMembersString';
import wrapFolderTitle from '@components/wrappers/folderTitle';
import shake from '@helpers/dom/shake';
import {toastNew} from '@components/toast';
import type {SharedFolderManagers, SharedFolderPrimitives, SharedFolderSelector, SharedFolderTabBridge} from '@components/vueTabs/sharedFolderModel';

export function createSharedFolderLegacyBridge(options: {
  tab: SharedFolderTabBridge,
  managers: SharedFolderManagers
}): SharedFolderPrimitives {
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
      }) as unknown as SharedFolderSelector;
    },
    async renderDialog({peerId, container, middleware, selected, checkbox}) {
      const dialogElement = appDialogsManager.addDialogNew({
        peerId,
        container,
        rippleEnabled: true,
        avatarSize: 'abitbigger',
        meAsSaved: false,
        wrapOptions: {middleware}
      });
      (dialogElement.container as any).dialogElement = dialogElement;
      dialogElement.dom.containerEl.append(checkbox);
      return {
        container: dialogElement.container,
        subtitle: dialogElement.dom.lastMessageSpan
      };
    },
    createInviteLink({url, listenerSetter, onDelete}) {
      const section = new SettingSection({name: 'InviteLink'});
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
    renderChatMembers(chat: Chat, managers) {
      return getChatMembersString(chat.id, managers, chat);
    },
    rejectSelection(element, peer) {
      if(peer._ === 'user') {
        toastNew({langPackKey: 'SharedFolder.Toast.NoPrivate'});
      } else {
        const langPackKey = (peer as Chat.channel).pFlags?.broadcast ? 'SharedFolder.Toast.NoAdminChannel' : 'SharedFolder.Toast.NoAdminGroup';
        toastNew({langPackKey});
      }
      shake(element);
    }
  };
}
