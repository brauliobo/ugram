import EditContactModal from '@components/profile/EditContactModal.vue';
import {mountOverlayEditModal} from '@components/profile/editModalOverlay';
import rootScope from '@lib/rootScope';

export function openEditContactModal({peerId, managers, actions} = {}) {
  const resolvedManagers = managers || {
    usersManager: rootScope.managers.appUsersManager,
    privacyManager: rootScope.managers.appPrivacyManager,
    profileManager: rootScope.managers.appProfileManager,
    notificationsManager: rootScope.managers.appNotificationsManager,
    messagesManager: rootScope.managers.appMessagesManager
  };

  return mountOverlayEditModal({
    component: EditContactModal,
    owner: 'edit-contact-modal',
    route: peerId ? {resource: 'profiles', id: String(peerId), action: 'edit'} : undefined,
    createProps: ({close, middleware}) => ({
      peerId,
      managers: resolvedManagers,
      actions,
      middleware,
      onClose: close
    })
  });
}
