import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createRoot} from 'solid-js';
import '@helpers/peerIdPolyfill';

vi.hoisted(() => {
    class IntersectionObserverMock {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() { return []; }
    }
    vi.stubGlobal('IntersectionObserver', IntersectionObserverMock);
});

const mocks = vi.hoisted(() => ({
    loadAvatar: vi.fn(),
    isAvatarCached: vi.fn(),
    peer: undefined
}));

vi.mock('@lib/rootScope', () => ({
    default: {
        myId: 1,
        managers: {
            appChatsManager: {getChat: vi.fn()},
            dialogsStorage: {getForumTopic: vi.fn()}
        },
        addEventListener: vi.fn()
    }
}));

vi.mock('@lib/apiManagerProxy', () => ({
    default: {
        getPeer: () => mocks.peer,
        getUser: vi.fn(),
        isAvatarCached: mocks.isAvatarCached,
        isMonoforum: vi.fn(() => false),
        loadAvatar: mocks.loadAvatar
    }
}));

vi.mock('@appManagers/utils/peers/getPeerPhoto', () => ({
    default: (peer) => peer?.photo
}));

vi.mock('@appManagers/utils/peers/getPeerColorById', () => ({
    getPeerAvatarColorByPeer: () => 'blue'
}));

vi.mock('@helpers/liteMode', () => ({
    default: {isAvailable: () => false}
}));

vi.mock('@components/animationIntersector', () => ({
    default: {}
}));

vi.mock('@components/wrappers/photo', () => ({
    default: vi.fn()
}));

vi.mock('@components/wrappers/messageActionTextNewUnsafe', () => ({
    wrapTopicIcon: vi.fn()
}));

vi.mock('@components/currencyStarIcon', () => ({
    default: vi.fn()
}));

vi.mock('@helpers/canvas/dashedCircle', () => ({
    default: class {
        create() {
            return document.createElement('canvas');
        }

        render() {}
    }
}));

vi.mock('@environment/webpSupport', () => ({
    default: true
}));

vi.mock('@lib/accounts/getCurrentAccount', () => ({
    getCurrentAccount: () => 0
}));

vi.mock('@helpers/solid/appSettings', () => ({
    appSettings: {savedAsForum: false}
}));

import {AvatarNew} from '@components/avatarNew';

const makePeer = (id, name, photoId = id) => ({
    _: 'user',
    id,
    first_name: name,
    photo: {
        _: 'userProfilePhoto',
        photo_id: photoId
    }
});

const deferred = () => {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return {promise, reject, resolve};
};

const mountAvatar = (props) => {
    let avatar;
    let dispose;
    createRoot((rootDispose) => {
        dispose = rootDispose;
        avatar = AvatarNew({size: 72, ...props});
        document.body.append(avatar.node);
    });
    return {avatar, dispose};
};

const flush = async() => {
    await Promise.resolve();
    await Promise.resolve();
};

let disposers;

beforeEach(() => {
    disposers = [];
    mocks.isAvatarCached.mockReturnValue(false);
    mocks.peer = undefined;
    Object.defineProperty(HTMLImageElement.prototype, 'decode', {
        configurable: true,
        value: vi.fn().mockResolvedValue(undefined)
    });
});

afterEach(() => {
    disposers.forEach((dispose) => dispose());
    document.body.replaceChildren();
    delete HTMLImageElement.prototype.decode;
    vi.restoreAllMocks();
    vi.clearAllMocks();
});

describe('AvatarNew image precedence', () => {
    it('shows initials while an uncached avatar is loading', () => {
        const load = deferred();
        const peer = makePeer(11, 'Alice Example');
        mocks.peer = peer;
        mocks.loadAvatar.mockReturnValue(load.promise);
        const mounted = mountAvatar({peerId: 11..toPeerId(), peer});
        disposers.push(mounted.dispose);

        expect(mounted.avatar.node.querySelector('.avatar-abbreviation')?.textContent).toBe('AE');
        expect(mounted.avatar.node.querySelector('.avatar-photo')).toBeNull();
    });

    it('removes initials after a downloaded photo renders successfully', async() => {
        const load = deferred();
        const peer = makePeer(12, 'Bob Example');
        mocks.peer = peer;
        mocks.loadAvatar.mockReturnValue(load.promise);
        const mounted = mountAvatar({peerId: 12..toPeerId(), peer});
        disposers.push(mounted.dispose);

        load.resolve('blob:bob-avatar');
        await mounted.avatar.readyPromise;

        expect(mounted.avatar.node.querySelector('.avatar-abbreviation')).toBeNull();
        expect(mounted.avatar.node.querySelector('.avatar-photo')?.src).toBe('blob:bob-avatar');
    });

    it('removes initials after a stripped thumbnail renders successfully', async() => {
        const load = deferred();
        const peer = makePeer(17, 'Grace Example');
        peer.photo.stripped_thumb = new Uint8Array([2, 3, 4]);
        mocks.peer = peer;
        mocks.loadAvatar.mockReturnValue(load.promise);
        const mounted = mountAvatar({peerId: 17..toPeerId(), peer});
        disposers.push(mounted.dispose);
        await flush();

        expect(mounted.avatar.node.querySelector('.avatar-abbreviation')).toBeNull();
        expect(mounted.avatar.node.querySelector('.avatar-photo-thumbnail')).not.toBeNull();
    });

    it('keeps initials and excludes broken media after decode failure', async() => {
        const load = deferred();
        const peer = makePeer(13, 'Carol Example');
        mocks.peer = peer;
        mocks.loadAvatar.mockReturnValue(load.promise);
        HTMLImageElement.prototype.decode.mockRejectedValueOnce(new Error('cannot be decoded'));
        const mounted = mountAvatar({peerId: 13..toPeerId(), peer});
        disposers.push(mounted.dispose);

        load.resolve('blob:broken-carol-avatar');
        await mounted.avatar.readyPromise;

        expect(mounted.avatar.node.querySelector('.avatar-abbreviation')?.textContent).toBe('CE');
        expect(mounted.avatar.node.querySelector('.avatar-photo')).toBeNull();
    });

    it('renders cached media without exposing initials', async() => {
        const peer = makePeer(14, 'David Example');
        mocks.peer = peer;
        mocks.isAvatarCached.mockReturnValue(true);
        mocks.loadAvatar.mockReturnValue('blob:cached-david-avatar');
        const mounted = mountAvatar({peerId: 14..toPeerId(), peer});
        disposers.push(mounted.dispose);
        await mounted.avatar.readyPromise;

        expect(mounted.avatar.node.querySelector('.avatar-abbreviation')).toBeNull();
        expect(mounted.avatar.node.querySelector('.avatar-photo')?.src).toBe('blob:cached-david-avatar');
    });

    it('drops stale media and preserves the next peer fallback during rerender', async() => {
        const firstLoad = deferred();
        const secondLoad = deferred();
        const firstPeer = makePeer(15, 'Erin First');
        const secondPeer = makePeer(16, 'Frank Second');
        mocks.peer = firstPeer;
        mocks.loadAvatar.mockReturnValueOnce(firstLoad.promise).mockReturnValueOnce(secondLoad.promise);
        const mounted = mountAvatar({peerId: 15..toPeerId(), peer: firstPeer});
        disposers.push(mounted.dispose);

        const rerender = mounted.avatar.render({peerId: 16..toPeerId(), peer: secondPeer});
        await flush();
        expect(mounted.avatar.node.querySelector('.avatar-abbreviation')?.textContent).toBe('FS');

        firstLoad.resolve('blob:stale-erin-avatar');
        await flush();
        expect(mounted.avatar.node.querySelector('.avatar-photo')).toBeNull();
        expect(mounted.avatar.node.querySelector('.avatar-abbreviation')?.textContent).toBe('FS');

        secondLoad.reject(new Error('download failed'));
        await rerender;
        expect(mounted.avatar.node.querySelector('.avatar-abbreviation')?.textContent).toBe('FS');
    });
});
