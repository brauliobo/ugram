import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import {scaffoldVueTabEventable} from '@components/vueTabs/scaffoldVueTabEventable';
import rootScope from '@lib/rootScope';

export function getUserPermissionsTitle(payload) {
  return 'communityId' in payload ?
    'EditAdmin' :
    (payload.addingBot && !payload.addingBot.existingAdmin ?
      'AddBot' :
      (payload.editingAdmin ? 'EditAdmin' : 'UserRestrictions'));
}

export const AppUserPermissionsTab = scaffoldVueTabEventable({
  title: getUserPermissionsTitle,
  vapor: false,
  getComponentModule: () => import('../vueTabs/UserPermissionsTab.vue'),
  getComponentProps: function(payload) {
    const tab = {
      header: this.header,
      close: () => this.close(),
      setConfirmationGuard: (guard) => {
        this.isConfirmationNeededOnClose = guard;
      },
      container: this.container,
      content: this.content,
      title: this.title,
      slider: this.slider,
      middleware: this.middlewareHelper.get(),
      listenerSetter: this.listenerSetter,
      managers: this.managers
    };
    const managers = {
      appChatsManager: this.managers.appChatsManager,
      appCommunitiesManager: this.managers.appCommunitiesManager,
      appUsersManager: this.managers.appUsersManager,
      appPeersManager: this.managers.appPeersManager,
      appProfileManager: this.managers.appProfileManager,
      appMessagesManager: this.managers.appMessagesManager
    };
    return {tab, payload, managers, myId: rootScope.myId};
  }
});

export function openUserPermissionsTab(slider, chatId, participant, isAdmin, options) {
  slider.createTab(AppUserPermissionsTab).open({
    participant,
    chatId,
    userId: getParticipantPeerId(participant).toUserId(),
    editingAdmin: isAdmin,
    ...options
  });
}

export function openCommunityUserPermissionsTab(slider, communityId, participantId, participant, onUpdated) {
  slider.createTab(AppUserPermissionsTab).open({
    communityId,
    participantId,
    participant,
    editingAdmin: true,
    onUpdated
  });
}
