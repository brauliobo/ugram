import { render } from 'solid-js/web';
import { i18n } from '@lib/langPack';
import AppSelectPeers from '@components/appSelectPeers';
import CommunityAvatar, { CommunityAvatarEditor } from '@components/communities/communityAvatar';
import CommunityPeerDialogList, { CommunityDialogList } from '@components/communities/communityPeerDialogList';
import { CommunityPendingRequestRow } from '@components/communities/communityPendingRequest';
function mountSolid(target, factory) {
    target.replaceChildren();
    const dispose = render(factory, target);
    return () => {
        dispose();
        target.replaceChildren();
    };
}
export function createCommunityManagementBridge() {
    return {
        renderAvatar(options) {
            return mountSolid(options.target, () => (<CommunityAvatar peerId={options.peerId} community={options.community} title={options.title} size={options.size}/>));
        },
        renderAvatarEditor(options) {
            return mountSolid(options.target, () => (<CommunityAvatarEditor avatarEdit={options.avatarEdit} peerId={options.peerId} community={options.community} title={options.title} hasPreview={options.hasPreview}/>));
        },
        renderCommunityList(options) {
            return mountSolid(options.target, () => (<CommunityDialogList communities={options.communities} middleware={options.middleware} onClick={(community) => options.onClick(community)}/>));
        },
        renderPeerList(options) {
            return mountSolid(options.target, () => (<CommunityPeerDialogList {...options.props}/>));
        },
        renderPendingRequest(options) {
            return mountSolid(options.target, () => (<CommunityPendingRequestRow request={options.request} disabled={options.disabled} onApply={options.onApply}/>));
        },
        createPeerSelector(options) {
            return new AppSelectPeers(options);
        },
        showPendingUndo(options) {
            const content = document.createElement('span');
            const undo = document.createElement('a');
            undo.href = '#';
            undo.textContent = 'Undo';
            undo.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                options.onUndo();
            });
            content.append(i18n(options.reject ? 'Community.RequestDeclined' : 'Community.RequestAdded'), ' ', undo);
            import('@components/toast').then(({ toast }) => {
                toast(content, options.onCommit, 3000);
            });
        }
    };
}
export function createCommunityManagementBridgeForTab(_tab) {
    return createCommunityManagementBridge();
}
