import EditContactModal from '@components/profile/EditContactModal.vue';
import {mountOverlayEditModal} from '@components/profile/editModalOverlay';

export function openEditContactModal({peerId, actions} = {}) {
  return mountOverlayEditModal({
    component: EditContactModal,
    owner: 'edit-contact-modal',
    route: peerId ? {resource: 'profiles', id: String(peerId), action: 'edit'} : undefined,
    createProps: ({close, middleware}) => ({
      peerId,
      actions,
      middleware,
      onClose: close
    })
  });
}
