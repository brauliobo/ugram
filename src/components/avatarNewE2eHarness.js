import {AvatarNew} from '@components/avatarNew';
import backend from '@backend';

export function mountSavedAvatarE2eHarness() {
    const host = document.createElement('div');
    host.dataset.testid = 'saved-avatar-production-host';
    document.body.append(host);

    const avatar = AvatarNew({
        peerId: backend.session.peekMyId(),
        size: 72,
        isDialog: true
    });
    avatar.node.dataset.testid = 'saved-avatar-production';
    host.append(avatar.node);

    return () => {
        avatar.dispose();
        host.remove();
    };
}
