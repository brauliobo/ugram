import {createRoot} from 'solid-js';
import {AvatarNew} from '@components/avatarNew';
import rootScope from '@lib/rootScope';

export function mountSavedAvatarE2eHarness() {
    const host = document.createElement('div');
    host.dataset.testid = 'saved-avatar-production-host';
    document.body.append(host);

    let dispose;
    createRoot((rootDispose) => {
        dispose = rootDispose;
        const avatar = AvatarNew({
            peerId: rootScope.myId,
            size: 72,
            isDialog: true
        });
        avatar.node.dataset.testid = 'saved-avatar-production';
        host.append(avatar.node);
    });

    return () => {
        dispose();
        host.remove();
    };
}
