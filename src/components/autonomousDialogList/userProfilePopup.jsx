import {createRoot} from 'solid-js';
import PeerProfile, {renderPeerProfile} from '@components/peerProfile';
import PopupElement from '@components/popups';
import UserProfileDialogHeader from '@components/profile/userProfileDialogHeader';
import {
    UserProfileDialogProductionActions,
    UserProfileDialogProductionSections
} from '@components/profile/userProfileDialogProduction';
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
                avatarAddon: () => <UserProfileDialogHeader
                    peerId={peerId}
                    middleware={this.middlewareHelper.get()}
                    name={<PeerProfile.Name/>}
                    status={<PeerProfile.Subtitle/>}
                />,
                headerAddon: () => <UserProfileDialogProductionActions peerId={peerId} close={() => this.hide()} controller={options.controller}/>,
                contentAddon: () => <UserProfileDialogProductionSections peerId={peerId} close={() => this.hide()} controller={options.controller}/>
            }, SolidJSHotReloadGuardProvider));
        });
    }
}
export function openDialogUserProfile(peerId, options) {
    PopupElement.getPopups(DialogUserProfilePopup).forEach((popup) => popup.forceHide());
    PopupElement.createPopup(DialogUserProfilePopup, peerId, options).show();
}
