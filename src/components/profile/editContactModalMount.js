import EditContactModal from '@components/profile/EditContactModal.vue';
import {mountOverlayEditModal} from '@components/profile/editModalOverlay';
import rootScope from '@lib/rootScope';
import backend from '@backend';

export function openEditContactModal({peerId, managers, actions} = {}) {
  const resolvedManagers = managers || {
    usersManager: backend.users,
    privacyManager: backend.privacy,
    profileManager: backend.profile,
    notificationsManager: backend.account,
    messagesManager: backend.messages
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
