import { createRoot } from 'solid-js';
import { renderPeerProfile } from '@components/peerProfile';
import PopupElement from '@components/popups';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
export class DialogUserProfilePopup extends PopupElement {
    constructor(peerId) {
        super('popup-peer popup-user-profile', {
            closable: true,
            overlayClosable: true,
            body: true,
            scrollable: true
        });
        this.container.classList.add('profile-container');
        createRoot((dispose) => {
            this.middlewareHelper.onDestroy(dispose);
            this.scrollable.append(renderPeerProfile({
                peerId,
                isDialog: true,
                scrollable: this.scrollable,
                setCollapsedOn: this.container
            }, SolidJSHotReloadGuardProvider));
        });
    }
}
export function openDialogUserProfile(peerId) {
    PopupElement.getPopups(DialogUserProfilePopup).forEach((popup) => popup.hide());
    PopupElement.createPopup(DialogUserProfilePopup, peerId).show();
}
