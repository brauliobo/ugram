import {createRoot} from 'solid-js';
import {renderPeerProfile} from '@components/peerProfile';
import PopupElement from '@components/popups';
import {UserProfileDialogActions, UserProfileDialogSections} from '@components/profile/userProfileDialogSurface';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
export class DialogUserProfilePopup extends PopupElement {
    constructor(peerId, options = {}) {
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
                setCollapsedOn: this.container,
                headerAddon: () => <UserProfileDialogActions peerId={peerId} close={() => this.hide()} controller={options.controller}/>,
                contentAddon: () => <UserProfileDialogSections peerId={peerId} close={() => this.hide()} controller={options.controller}/>
            }, SolidJSHotReloadGuardProvider));
        });
    }
}
export function openDialogUserProfile(peerId, options) {
    PopupElement.getPopups(DialogUserProfilePopup).forEach((popup) => popup.forceHide());
    PopupElement.createPopup(DialogUserProfilePopup, peerId, options).show();
}
