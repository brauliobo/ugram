import '@helpers/peerIdPolyfill';
import {HIDDEN_PEER_ID} from '@appManagers/constants';

vi.mock('@helpers/objectUrl', () => ({pinObjectURL: vi.fn(() => vi.fn())}));
vi.mock('@lib/apiManagerProxy', () => ({default: {}}));
vi.mock('@lib/rootScope', () => ({
  default: {
    addEventListener: vi.fn(),
    managers: {},
    myId: 0,
    removeEventListener: vi.fn()
  }
}));

import {createSessionAvatarController} from '@components/vueTabs/sessionAvatarController';

function createEventSource() {
  const listeners = new Map();
  return {
    addEventListener(name, listener) {
      const set = listeners.get(name) || new Set();
      set.add(listener);
      listeners.set(name, set);
    },
    dispatch(name, value) {
      listeners.get(name)?.forEach((listener) => listener(value));
    },
    listenerCount() {
      return [...listeners.values()].reduce((count, set) => count + set.size, 0);
    },
    removeEventListener(name, listener) {
      listeners.get(name)?.delete(listener);
    }
  };
}

function createMiddleware() {
  let active = true;
  let version = 0;
  const helper = {
    clean: vi.fn(() => version++),
    destroy: vi.fn(() => {
      active = false;
      version++;
    }),
    get() {
      const current = version;
      return () => active && current === version;
    }
  };
  return {create: () => helper, helper};
}

function user(photo = undefined) {
  return {
    _: 'user',
    first_name: 'Alice',
    id: 42,
    last_name: 'Example',
    pFlags: {premium: true},
    photo
  };
}

function photo(id, hasVideo = false) {
  return {
    _: 'userProfilePhoto',
    pFlags: {has_video: hasVideo},
    photo_id: id
  };
}

const flush = async() => {
  await Promise.resolve();
  await Promise.resolve();
};

function setup({peer = user(), withVideo = false} = {}) {
  const eventSource = createEventSource();
  const middleware = createMiddleware();
  const unpin = vi.fn();
  let currentPeer = peer;
  const avatarProxy = {
    getPeer: vi.fn(() => currentPeer),
    loadAvatar: vi.fn((peerId, peerPhoto, size) => size === 'photo_video' ? 'blob:video' : 'blob:image')
  };
  const dependencies = {
    avatarProxy,
    eventSource,
    managers: {
      appAvatarsManager: {getAvatarVideoStartTs: vi.fn(async() => 1.5)},
      appChatsManager: {getChat: vi.fn()}
    },
    myId: 1,
    pinObjectURL: vi.fn(() => unpin)
  };
  const controller = createSessionAvatarController({
    middleware,
    peerId: 42,
    size: 48,
    withVideo
  }, dependencies);
  return {
    avatarProxy,
    controller,
    dependencies,
    eventSource,
    middleware,
    setPeer: (nextPeer) => currentPeer = nextPeer,
    unpin
  };
}

describe('session avatar controller', () => {
  it('uses a real photo without pinning a plain image URL', async() => {
    const context = setup({peer: user(photo('static'))});
    await context.controller.refresh();

    expect(context.controller.getSnapshot()).toMatchObject({
      hasPhoto: true,
      imageUrl: 'blob:image',
      initials: '',
      label: 'Alice Example'
    });
    expect(context.dependencies.pinObjectURL).not.toHaveBeenCalled();
    context.controller.dispose();
  });

  it('shows initials only when the peer has no Telegram photo', async() => {
    const context = setup();
    await context.controller.refresh();

    expect(context.controller.getSnapshot()).toMatchObject({
      hasPhoto: false,
      imageUrl: undefined,
      initials: 'AE'
    });
    expect(context.avatarProxy.loadAvatar).not.toHaveBeenCalled();
    context.controller.dispose();
  });

  it('pins looping video URLs and releases them on photo update and disposal', async() => {
    const context = setup({peer: user(photo('animated', true)), withVideo: true});
    await context.controller.refresh();
    await flush();

    expect(context.controller.getSnapshot()).toMatchObject({videoStartTs: 1.5, videoUrl: 'blob:video'});
    expect(context.dependencies.pinObjectURL).toHaveBeenCalledExactlyOnceWith('blob:video');

    context.setPeer(user());
    context.eventSource.dispatch('avatar_update', {peerId: 42});
    await flush();
    expect(context.unpin).toHaveBeenCalledOnce();
    expect(context.controller.getSnapshot()).toMatchObject({hasPhoto: false, initials: 'AE'});

    context.controller.dispose();
    expect(context.eventSource.listenerCount()).toBe(0);
    expect(context.middleware.helper.destroy).toHaveBeenCalledOnce();
  });

  it.each(['peer_title_edit', 'peer_full_update'])('reacts to matching %s events', async(eventName) => {
    const context = setup();
    await context.controller.refresh();
    context.setPeer({...user(), first_name: 'Beatrice', last_name: 'Updated'});

    context.eventSource.dispatch(eventName, eventName === 'peer_full_update' ? 42 : {peerId: 42});
    await flush();

    expect(context.controller.getSnapshot()).toMatchObject({initials: 'BU', label: 'Beatrice Updated'});
    context.controller.dispose();
  });

  it('keeps failed photo state visible instead of concealing it with initials', async() => {
    const context = setup({peer: user(photo('broken'))});
    context.avatarProxy.loadAvatar.mockRejectedValueOnce(new Error('FILE_ID_INVALID'));
    await context.controller.refresh();

    expect(context.controller.getSnapshot()).toMatchObject({
      error: expect.any(Error),
      hasPhoto: true,
      imageUrl: undefined,
      initials: ''
    });
    context.controller.dispose();
  });

  it('resolves native special icons without loading peer media', async() => {
    const context = setup();
    await context.controller.update({peerId: HIDDEN_PEER_ID});

    expect(context.controller.getSnapshot()).toMatchObject({color: 'violet', icon: 'author_hidden'});
    expect(context.avatarProxy.loadAvatar).not.toHaveBeenCalled();
    context.controller.dispose();
  });

  it('fetches linked monoforum channel using positive chatId', async() => {
    const linkedPhoto = {_: 'chatPhoto', photo_id: 'monoforum-photo'};
    const monoforumPeer = {
      _: 'channel',
      id: 700,
      linked_monoforum_id: 888,
      pFlags: {monoforum: true},
      title: 'Direct Channel'
    };
    const context = setup({peer: monoforumPeer});
    context.dependencies.managers.appChatsManager.getChat.mockResolvedValueOnce({
      _: 'channel',
      id: 888,
      photo: linkedPhoto,
      title: 'Parent Channel'
    });
    await context.controller.refresh();

    expect(context.dependencies.managers.appChatsManager.getChat).toHaveBeenCalledExactlyOnceWith(888);
    expect(context.controller.getSnapshot()).toMatchObject({
      hasPhoto: true,
      imageUrl: 'blob:image',
      monoforum: true
    });
    context.controller.dispose();
  });

  it('keeps previous imageUrl, videoUrl, and video pin intact while reloading and releases old pin only after swap', async() => {
    let resolveNextImage;
    let resolveNextVideo;
    const context = setup({peer: user(photo('v1', true)), withVideo: true});
    await context.controller.refresh();
    await flush();

    expect(context.controller.getSnapshot()).toMatchObject({
      imageUrl: 'blob:image',
      videoUrl: 'blob:video'
    });
    expect(context.unpin).not.toHaveBeenCalled();

    context.setPeer(user(photo('v2', true)));
    context.avatarProxy.loadAvatar.mockImplementation((_peerId, _photo, size) => {
      if(size === 'photo_video') {
        return new Promise((resolve) => { resolveNextVideo = resolve; });
      }
      return new Promise((resolve) => { resolveNextImage = resolve; });
    });

    const reloadPromise = context.controller.refresh({preferLivePeer: true});
    await flush();

    // Must not clear imageUrl, videoUrl, or unpin while awaiting new media
    expect(context.controller.getSnapshot()).toMatchObject({
      imageUrl: 'blob:image',
      loading: false,
      videoUrl: 'blob:video'
    });
    expect(context.unpin).not.toHaveBeenCalled();

    resolveNextImage('blob:image-v2');
    await reloadPromise;
    await flush();

    expect(context.controller.getSnapshot()).toMatchObject({
      imageUrl: 'blob:image-v2',
      videoUrl: 'blob:video'
    });
    expect(context.unpin).not.toHaveBeenCalled();

    resolveNextVideo('blob:video-v2');
    await flush();

    expect(context.controller.getSnapshot()).toMatchObject({
      imageUrl: 'blob:image-v2',
      videoUrl: 'blob:video-v2'
    });
    expect(context.dependencies.pinObjectURL).toHaveBeenCalledWith('blob:video-v2');
    expect(context.unpin).toHaveBeenCalledOnce();
    context.controller.dispose();
  });

  it.each(['peer_title_edit', 'peer_full_update'])('skips full refresh on %s when photo_id is unchanged and patches metadata in place', async(eventName) => {
    const context = setup({peer: user(photo('same-photo', true)), withVideo: true});
    await context.controller.refresh();
    await flush();

    context.avatarProxy.loadAvatar.mockClear();
    context.setPeer({...user(photo('same-photo', true)), first_name: 'Clara', last_name: 'Renamed'});

    context.eventSource.dispatch(eventName, eventName === 'peer_full_update' ? 42 : {peerId: 42});
    await flush();

    expect(context.avatarProxy.loadAvatar).not.toHaveBeenCalled();
    expect(context.unpin).not.toHaveBeenCalled();
    expect(context.controller.getSnapshot()).toMatchObject({
      imageUrl: 'blob:image',
      label: 'Clara Renamed',
      videoUrl: 'blob:video'
    });
    context.controller.dispose();
  });
});
