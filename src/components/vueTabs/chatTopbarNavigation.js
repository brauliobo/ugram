import {isParticipantAdmin} from '@appManagers/utils/chats/isParticipantAdmin';
import {ChatType} from '@components/chat/chatType';
import {toastNew} from '@components/toast';
import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';
import {openUserPermissionsTab} from '@components/vueTabs/userPermissionsNavigation';
import liteMode from '@helpers/liteMode';
import pause from '@helpers/schedulers/pause';
import {createAppSettingsContract} from '@lib/appSettingsContract';

const appSettingsContract = createAppSettingsContract();

export function openParticipantPermissions(owner, channelId, peerId) {
  return owner.managers.appProfileManager.getParticipant(channelId, peerId).then((participant) => {
    if(!participant) throw new Error('Participant is no longer available');
    openUserPermissionsTab(owner.slider, channelId, participant, isParticipantAdmin(participant));
    return pause(200);
  }).catch(() => toastNew({langPackKey: 'AdminRecentActions.UserNotMemberAnymore'}));
}

export const AppAdminRecentActionsTab = scaffoldVueTab({
    title: 'RecentActions',
    vapor: true,
  getComponentModule: () => import('../vueTabs/AdminRecentActionsTab.vue'),
  getComponentProps: function(payload) {
    const owner = this;
    const tab = {
      header: this.header,
      close: () => this.close(),
      setConfirmationGuard: (guard) => {
        this.isConfirmationNeededOnClose = guard;
      },
      container: this.container,
      content: this.content,
      scrollable: this.scrollable,
      slider: this.slider,
      managers: this.managers,
      middleware: this.middlewareHelper.get()
    };
    const managers = {
      appChatsManager: this.managers.appChatsManager,
      appProfileManager: this.managers.appProfileManager
    };
    const navigation = {
      openLogMessage(intent) {
        return owner.managers.appMessagesManager.saveLogsMessage(
          intent.channelId.toPeerId(true),
          intent.message
        ).then((message) => import('@lib/appImManager').then(({default: appImManager}) => appImManager.setPeer({
          messages: [message],
          peerId: intent.channelId.toPeerId(true),
          type: ChatType.Static
        })));
      },
      openParticipantPermissions(channelId, peerId) {
        return openParticipantPermissions(owner, channelId, peerId);
      },
      viewChat(nextPayload) {
        appSettingsContract.set('logsDiffView', false);
        owner.close();
        return import('@lib/appImManager').then(({default: appImManager}) => appImManager.setInnerPeer({
          peerId: nextPayload.channelId.toPeerId(true),
          type: ChatType.Logs
        }));
      }
    };
    return {managers, navigation, payload, tab};
  }
});

export const AppEditContactTab = scaffoldVueTab({
  title: 'Edit',
  vapor: false,
  getComponentModule: () => import('../vueTabs/EditContactTab.vue'),
  getComponentProps: function(peerId) {
    const tab = {
      header: this.header,
      close: () => this.close(),
      setConfirmationGuard: (guard) => {
        this.isConfirmationNeededOnClose = guard;
      },
      container: this.container,
      content: this.content,
      title: this.title,
      listenerSetter: this.listenerSetter,
      middlewareHelper: this.middlewareHelper,
      managers: this.managers,
      slider: this.slider
    };
    const managers = {
      usersManager: this.managers.appUsersManager,
      privacyManager: this.managers.appPrivacyManager,
      profileManager: this.managers.appProfileManager,
      notificationsManager: this.managers.appNotificationsManager,
      messagesManager: this.managers.appMessagesManager
    };
    return {tab, payload: peerId, managers};
  }
});

export function createChatTopbarNavigation(options) {
  const settings = options.settings || appSettingsContract;
  const isAnimationAvailable = options.isAnimationAvailable || (() => liteMode.isAvailable('animations'));
  const wait = options.wait || pause;

  return {
    async openAdminRecentActions() {
      if(!options.chat.popIfMoreThanOne()) {
        await options.chat.setPeer({peerId: options.chat.peerId});
      }
      settings.set('logsDiffView', true);
      options.sidebar.toggleSidebar(true, true);
      if(isAnimationAvailable()) await wait(100);
      options.sidebar.createTab(AppAdminRecentActionsTab).open({
        channelId: options.chat.peerId.toChatId(),
        isBroadcast: options.chat.isBroadcast
      });
    },
    openEditContact() {
      if(options.sidebar.isTabExists(AppEditContactTab)) return false;
      options.sidebar.createTab(AppEditContactTab).open(options.chat.peerId);
      options.sidebar.toggleSidebar(true);
      return true;
    }
  };
}
