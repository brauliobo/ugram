import {mountVueRegion, VueRegionMode} from '@/vue';
import PopupElement from '@components/popups';
import UserProfileDialog from '@components/profile/UserProfileDialog.vue';
import {
  createProductionUserProfileDialogController,
  translateUserProfileDialog
} from '@components/profile/userProfileDialogProduction';
import '@components/popups/peer.scss';

export class DialogUserProfilePopup extends PopupElement {
  constructor(peerId, options = {}) {
    super('popup-peer popup-user-profile', {
      closable: true,
      overlayClosable: true,
      body: true,
      scrollable: true
    });
    this.container.classList.add('profile-container');

    const host = document.createElement('div');
    host.dataset.vueMountOwner = 'conversation-user-profile-dialog';
    this.scrollable.append(host);
    const controller = createProductionUserProfileDialogController({
      actionController: options.controller,
      close: () => this.hide(),
      peerId
    });
    const mountHandle = mountVueRegion({
      component: UserProfileDialog,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {
        controller,
        middleware: this.middlewareHelper.get(),
        t: translateUserProfileDialog
      }
    });
    this.addEventListener('closeAfterTimeout', () => {
      mountHandle.unmount();
      host.remove();
    });
  }
}

export function openDialogUserProfile(peerId, options) {
  PopupElement.getPopups(DialogUserProfilePopup).forEach((popup) => popup.forceHide());
  PopupElement.createPopup(DialogUserProfilePopup, peerId, options).show();
}
