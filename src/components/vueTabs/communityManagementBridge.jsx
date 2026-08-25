import {render} from 'solid-js/web';
import {i18n} from '@lib/langPack';
import AppSelectPeers from '@components/appSelectPeers';
import {CommunityPendingRequestRow} from '@components/communities/communityPendingRequest';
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
            import('@components/toast').then(({toast}) => {
                toast(content, options.onCommit, 3000);
            });
        }
    };
}
export function createCommunityManagementBridgeForTab(_tab) {
    return createCommunityManagementBridge();
}
