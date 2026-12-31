import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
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
  peer: undefined,
  listeners: new Map(),
  getAvatarVideoStartTs: vi.fn(async() => 0),
  getUnreadType: vi.fn(async() => 'unread')
}));

vi.mock('@lib/rootScope', () => ({
  default: {
    myId: 1,
    managers: {
      appAvatarsManager: {getAvatarVideoStartTs: mocks.getAvatarVideoStartTs},
      appChatsManager: {getChat: vi.fn()},
      appStoriesManager: {getUnreadType: mocks.getUnreadType},
      dialogsStorage: {getForumTopic: vi.fn()}
    },
    addEventListener: vi.fn((name, listener) => {
      const set = mocks.listeners.get(name) || new Set();
      set.add(listener);
      mocks.listeners.set(name, set);
    }),
    removeEventListener: vi.fn((name, listener) => {
      mocks.listeners.get(name)?.delete(listener);
    })
  }
}));

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getPeer: () => mocks.peer,
    getUser: vi.fn(),
    invokeVoid: vi.fn(),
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

vi.mock('@stores/appSettings', () => ({
  appSettings: {savedAsForum: false}
}));

import {AvatarNew} from '@components/avatarNew';
import {mockBackend} from '@/tests/helpers/mockBackend';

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
  const avatar = AvatarNew({size: 72, ...props});
  document.body.append(avatar.node);
  return {
    avatar,
    dispose: () => {
      avatar.node.remove();
    }
  };
};

const flush = async() => {
  await Promise.resolve();
  await Promise.resolve();
};

let disposers;

beforeEach(() => {
  disposers = [];
  mocks.listeners.clear();
  mocks.isAvatarCached.mockReturnValue(false);
  mocks.peer = undefined;
  mockBackend({
    profile: {getAvatarVideoStartTs: mocks.getAvatarVideoStartTs},
    chats: {getChat: vi.fn()},
    stories: {getUnreadType: mocks.getUnreadType},
    dialogs: {getForumTopic: vi.fn()}
  });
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

  it('filters global story events by matching peerId and skips unchanged setStoriesSegments updates', async() => {
    const peerId = 21..toPeerId();
    const otherPeerId = 99..toPeerId();
    const peer = makePeer(21, 'Hannah Story');
    mocks.peer = peer;
    mocks.loadAvatar.mockReturnValue('blob:hannah');
    const onStoriesStatus = vi.fn();
    const mounted = mountAvatar({
      peerId,
      peer,
      storyId: 5,
      withStories: true,
      onStoriesStatus
    });
    disposers.push(() => {
      mounted.avatar.dispose();
      mounted.dispose();
    });
    await mounted.avatar.readyPromise;
    mocks.getUnreadType.mockClear();

    const emit = (name, payload) => {
      mocks.listeners.get(name)?.forEach((listener) => listener(payload));
    };

    emit('peer_stories', {peerId: otherPeerId, available: true});
    emit('stories_read', {peerId: otherPeerId, maxReadId: 1});
    emit('story_deleted', {peerId: otherPeerId, id: 1});
    emit('story_new', {peerId: otherPeerId, story: {id: 2}});
    await flush();
    expect(mocks.getUnreadType).not.toHaveBeenCalled();

    emit('story_new', {peerId, story: {id: 5}});
    await flush();
    expect(mocks.getUnreadType).toHaveBeenCalledTimes(1);

    onStoriesStatus.mockClear();
    mounted.avatar.setStoriesSegments([{length: 1, type: 'unread'}]);
    expect(onStoriesStatus).not.toHaveBeenCalled();

    mounted.avatar.setStoriesSegments([{length: 1, type: 'read'}]);
    expect(onStoriesStatus).toHaveBeenCalledTimes(1);
    mounted.avatar.setStoriesSegments([{length: 1, type: 'read'}]);
    expect(onStoriesStatus).toHaveBeenCalledTimes(1);
  });

  it('reconciles DOM incrementally without replacing identical img/video nodes or re-fading loaded images', async() => {
    const peerId = 22..toPeerId();
    const peer = makePeer(22, 'Ivan Video', 'photo-1');
    peer.photo.pFlags = {has_video: true};
    mocks.peer = peer;
    mocks.loadAvatar.mockImplementation((_peerId, _photo, size) => (
      size === 'photo_video' ? 'blob:ivan-video' : 'blob:ivan-photo-1'
    ));

    const mounted = mountAvatar({
      peerId,
      peer,
      withVideoAvatar: true
    });
    disposers.push(() => {
      mounted.avatar.dispose();
      mounted.dispose();
    });
    await mounted.avatar.readyPromise;
    await flush();

    const initialImg = mounted.avatar.node.querySelector('img.avatar-photo');
    const initialVideo = mounted.avatar.node.querySelector('video.avatar-video');
    expect(initialImg).not.toBeNull();
    expect(initialVideo).not.toBeNull();

    // Toggling auto-delete timer must NOT replace existing img or video DOM nodes
    mounted.avatar.setAutoDeletePeriod(86400);
    expect(mounted.avatar.node.querySelector('img.avatar-photo')).toBe(initialImg);
    expect(mounted.avatar.node.querySelector('video.avatar-video')).toBe(initialVideo);
    expect(mounted.avatar.node.querySelector('.avatar-auto-delete-timer')).not.toBeNull();

    // Updating to a new photo URL must NOT re-trigger fade-in on an already-loaded image
    const nextPhotoLoad = deferred();
    mocks.peer = makePeer(22, 'Ivan Video', 'photo-2');
    mocks.peer.photo.pFlags = {has_video: true};
    mocks.loadAvatar.mockImplementation((_peerId, _photo, size) => (
      size === 'photo_video' ? 'blob:ivan-video' : nextPhotoLoad.promise
    ));
    mocks.listeners.get('avatar_update')?.forEach((listener) => listener({peerId}));
    nextPhotoLoad.resolve('blob:ivan-photo-2');
    await flush();

    const photos = mounted.avatar.node.querySelectorAll('img.avatar-photo');
    expect(photos).toHaveLength(1);
    expect(photos[0].src).toBe('blob:ivan-photo-2');
    expect(photos[0].classList.contains('fade-in')).toBe(false);
    expect(mounted.avatar.node.querySelector('video.avatar-video')).toBe(initialVideo);
  });
});
