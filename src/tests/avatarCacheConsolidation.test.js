import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';
import {hasLoadedURL, markLoadedURL, forgetLoadedURL} from '@helpers/dom/loadedUrlCache';
import {HTTPHeaderNames, oneDayInSeconds, oneWeekInSeconds} from '@lib/constants';
import {isPersistentIconOrAvatarRequest, clearOldCacheInWatchedStorages} from '@lib/serviceWorker/clearOldCache';
import SharedObjectUrlCache, {
  resetSharedObjectURLCaches,
  SHARED_OBJECT_URL_CACHE_LIMITS,
  touchSharedObjectURLs
} from '@lib/mainWorker/sharedObjectUrlCache';
import {ObjectUrlRegistry} from '@lib/mainWorker/objectUrlRegistry';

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
  createObjectURL: vi.fn(),
  invokeVoid: vi.fn(),
  revokeObjectURL: vi.fn(),
  loadAvatar: vi.fn(),
  invalidateAvatar: vi.fn(),
  isAvatarCached: vi.fn(),
  peer: undefined,
  registry: undefined,
  commonSettings: {cacheTTL: 7 * 86400, cacheSize: 0},
  rootListeners: new Map()
}));

vi.mock('@lib/mainWorker/mainMessagePort', () => ({
  default: {
    getInstance: () => ({
      invokeVoid: mocks.invokeVoid
    })
  }
}));

vi.mock('@lib/mainWorker/objectUrlRegistry', async(importOriginal) => {
  const actual = await importOriginal();
  mocks.registry = new actual.ObjectUrlRegistry({
    createObjectURL: mocks.createObjectURL,
    revokeObjectURL: mocks.revokeObjectURL
  }, 0);
  return Object.assign(Object.assign({}, actual), {default: mocks.registry});
});

vi.mock('@lib/commonStateStorage', () => ({
  default: {
    get: vi.fn(async(key) => key === 'settings' ? mocks.commonSettings : undefined)
  }
}));

vi.mock('@lib/rootScope', () => ({
  default: {
    myId: 1,
    managers: {
      appChatsManager: {getChat: vi.fn()},
      appAvatarsManager: {getAvatarVideoStartTs: vi.fn(async() => 0)},
      dialogsStorage: {getForumTopic: vi.fn()}
    },
    addEventListener: vi.fn((name, listener) => {
      const set = mocks.rootListeners.get(name) || new Set();
      set.add(listener);
      mocks.rootListeners.set(name, set);
    }),
    removeEventListener: vi.fn((name, listener) => {
      mocks.rootListeners.get(name)?.delete(listener);
    })
  }
}));

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getPeer: () => mocks.peer,
    getUser: vi.fn(),
    isAvatarCached: mocks.isAvatarCached,
    isMonoforum: vi.fn(() => false),
    loadAvatar: mocks.loadAvatar,
    invalidateAvatar: mocks.invalidateAvatar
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
  default: vi.fn(() => document.createElement('span'))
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
import {createSessionAvatarController} from '@components/vueTabs/sessionAvatarController';
import {AppAvatarsManager} from '@appManagers/appAvatarsManager';
import ThumbsStorage from '@lib/storages/thumbs';
import CacheStorageController from '@lib/files/cacheStorage';
import {BACKEND_EVENTS} from '@backend';

const flush = async() => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

const makePeer = (id, name, photoId = `photo-${id}`, withStripped = false) => ({
  _: 'user',
  id,
  first_name: name,
  photo: {
    _: 'userProfilePhoto',
    dc_id: 2,
    pFlags: {},
    photo_id: photoId,
    ...(withStripped ? {stripped_thumb: new Uint8Array([1, 2, 3, 4])} : {})
  }
});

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

describe('Avatar & icon cache consolidation and recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadAvatar.mockReset();
    mocks.invalidateAvatar.mockReset();
    mocks.isAvatarCached.mockReset();
    mocks.rootListeners.clear();
    mocks.peer = undefined;
    mocks.isAvatarCached.mockReturnValue(false);
    mocks.invalidateAvatar.mockResolvedValue(undefined);
    let nextUrl = 0;
    mocks.createObjectURL.mockImplementation(() => `blob:avatar/${++nextUrl}`);
    Object.defineProperty(HTMLImageElement.prototype, 'decode', {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined)
    });
  });

  afterEach(() => {
    resetSharedObjectURLCaches();
    mocks.registry.dispose();
    document.body.replaceChildren();
    delete HTMLImageElement.prototype.decode;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('recovers from an evicted/revoked blob URL instead of staying stuck on the blurred stripped thumb', async() => {
    const peer = makePeer(101, 'Ada', 'photo-101', true);
    mocks.peer = peer;
    mocks.loadAvatar
      .mockResolvedValueOnce('blob:revoked-101')
      .mockResolvedValueOnce('blob:rehydrated-101');

    HTMLImageElement.prototype.decode.mockImplementation(function() {
      if(this.src === 'blob:revoked-101') {
        return Promise.reject(new Error('cannot be decoded'));
      }
      return Promise.resolve();
    });

    const avatar = AvatarNew({peerId: 101..toPeerId(), peer, size: 54});
    document.body.append(avatar.node);
    await flush();
    await flush();

    expect(mocks.invalidateAvatar).toHaveBeenCalledWith(101..toPeerId(), 'photo_small', 'blob:revoked-101', {
      dropDiskCache: false,
      photo: peer.photo
    });
    expect(mocks.loadAvatar).toHaveBeenCalledTimes(2);
    expect(avatar.node.querySelector('.avatar-photo-thumbnail')).toBeNull();
    expect(avatar.node.querySelector('.avatar-photo')?.src).toBe('blob:rehydrated-101');
    avatar.dispose();
  });

  it('recovers when a fast-path loadedURL blob fires an asynchronous img error event', async() => {
    const peer = makePeer(102, 'Grace', 'photo-102', true);
    mocks.peer = peer;
    markLoadedURL('blob:stale-fastpath-102');
    mocks.loadAvatar
      .mockResolvedValueOnce('blob:stale-fastpath-102')
      .mockResolvedValueOnce('blob:fresh-fastpath-102');

    const avatar = AvatarNew({peerId: 102..toPeerId(), peer, size: 54});
    document.body.append(avatar.node);
    await flush();

    const firstImg = avatar.node.querySelector('img.avatar-photo:not(.avatar-photo-thumbnail)');
    expect(firstImg?.src).toBe('blob:stale-fastpath-102');

    firstImg.dispatchEvent(new Event('error'));
    await flush();
    await flush();

    expect(hasLoadedURL('blob:stale-fastpath-102')).toBe(false);
    expect(mocks.invalidateAvatar).toHaveBeenCalledWith(102..toPeerId(), 'photo_small', 'blob:stale-fastpath-102', {
      dropDiskCache: false,
      photo: peer.photo
    });
    expect(avatar.node.querySelector('img.avatar-photo:not(.avatar-photo-thumbnail)')?.src).toBe('blob:fresh-fastpath-102');
    forgetLoadedURL('blob:fresh-fastpath-102');
    avatar.dispose();
  });

  it('reuses the already-decoded <img> across snapshot updates so evicted URLs are not re-decoded unnecessarily', async() => {
    const peer = makePeer(103, 'Linus', 'photo-103', false);
    mocks.peer = peer;
    mocks.loadAvatar.mockResolvedValueOnce('blob:decoded-103');

    const avatar = AvatarNew({peerId: 103..toPeerId(), peer, size: 54});
    document.body.append(avatar.node);
    await flush();

    const initialImg = avatar.node.querySelector('img.avatar-photo');
    expect(initialImg?.src).toBe('blob:decoded-103');
    expect(HTMLImageElement.prototype.decode).toHaveBeenCalledTimes(1);

    avatar.setIsSubscribed(true);
    avatar.setAutoDeletePeriod(86400);
    await flush();

    const afterUpdateImg = avatar.node.querySelector('img.avatar-photo');
    expect(afterUpdateImg).toBe(initialImg);
    expect(HTMLImageElement.prototype.decode).toHaveBeenCalledTimes(1);
    avatar.dispose();
  });

  it('drops disk cache on second consecutive decode failure and retries cleanly', async() => {
    const peer = makePeer(104, 'Ken', 'photo-104');
    const eventSource = createEventSource();
    const middleware = createMiddleware();
    const invalidateAvatar = vi.fn().mockResolvedValue(undefined);
    const loadAvatar = vi.fn()
      .mockResolvedValueOnce('blob:corrupt-1')
      .mockResolvedValueOnce('blob:corrupt-2')
      .mockResolvedValueOnce('blob:redownloaded-3');

    const controller = createSessionAvatarController({
      middleware,
      peerId: 104,
      size: 54
    }, {
      avatarProxy: {getPeer: () => peer, invalidateAvatar, loadAvatar},
      eventSource,
      managers: {appAvatarsManager: {getAvatarVideoStartTs: vi.fn()}, appChatsManager: {getChat: vi.fn()}},
      myId: 1,
      pinObjectURL: vi.fn(() => vi.fn())
    });

    await controller.refresh();
    expect(controller.getSnapshot().imageUrl).toBe('blob:corrupt-1');

    controller.imageFailed(new Error('decode failed 1'));
    await flush();
    expect(invalidateAvatar).toHaveBeenNthCalledWith(1, 104, 'photo_small', 'blob:corrupt-1', {
      dropDiskCache: false,
      photo: peer.photo
    });
    expect(controller.getSnapshot().imageUrl).toBe('blob:corrupt-2');

    controller.imageFailed(new Error('decode failed 2'));
    await flush();
    expect(invalidateAvatar).toHaveBeenNthCalledWith(2, 104, 'photo_small', 'blob:corrupt-2', {
      dropDiskCache: true,
      photo: peer.photo
    });
    expect(controller.getSnapshot()).toMatchObject({
      imageError: false,
      imageUrl: 'blob:redownloaded-3'
    });
    controller.dispose();
  });

  it('retries failed avatar downloads automatically and recovers on reconnect or peer_cache_update', async() => {
    vi.useFakeTimers();
    let currentPeer = makePeer(105, 'Margaret', 'photo-105');
    const eventSource = createEventSource();
    const middleware = createMiddleware();
    const loadAvatar = vi.fn()
      .mockRejectedValueOnce(new Error('NETWORK_DOWN'))
      .mockResolvedValueOnce('blob:recovered-after-retry');

    const controller = createSessionAvatarController({
      middleware,
      peerId: 105,
      size: 54
    }, {
      avatarProxy: {getPeer: () => currentPeer, loadAvatar},
      eventSource,
      managers: {appAvatarsManager: {getAvatarVideoStartTs: vi.fn()}, appChatsManager: {getChat: vi.fn()}},
      myId: 1,
      pinObjectURL: vi.fn(() => vi.fn()),
      retryDelayMs: 500
    });

    await controller.refresh();
    expect(controller.getSnapshot().error).toBeInstanceOf(Error);
    expect(controller.getSnapshot().imageUrl).toBeUndefined();

    await vi.advanceTimersByTimeAsync(500);
    await flush();
    expect(controller.getSnapshot()).toMatchObject({
      error: undefined,
      imageUrl: 'blob:recovered-after-retry',
      loading: false
    });

    // Unrelated peer_cache_update does NOT churn a healthy loaded avatar
    loadAvatar.mockClear();
    eventSource.dispatch(BACKEND_EVENTS.PEER_CACHE_UPDATE, 105);
    await flush();
    expect(loadAvatar).not.toHaveBeenCalled();

    // New photo_id on peer_cache_update refreshes immediately
    currentPeer = makePeer(105, 'Margaret', 'photo-105-v2');
    loadAvatar.mockResolvedValueOnce('blob:new-photo-v2');
    eventSource.dispatch(BACKEND_EVENTS.PEER_CACHE_UPDATE, 105);
    await flush();
    expect(controller.getSnapshot().imageUrl).toBe('blob:new-photo-v2');

    // Connection recovery retries failed avatar immediately
    currentPeer = makePeer(105, 'Margaret', 'photo-105-v3');
    loadAvatar.mockRejectedValueOnce(new Error('OFFLINE')).mockResolvedValueOnce('blob:reconnected-v3');
    eventSource.dispatch(BACKEND_EVENTS.PEER_CACHE_UPDATE, 105);
    await flush();
    expect(controller.getSnapshot().error).toBeInstanceOf(Error);

    eventSource.dispatch(BACKEND_EVENTS.CONNECTION_STATUS_CHANGE, {status: ConnectionStatus.Connected});
    await flush();
    expect(controller.getSnapshot().imageUrl).toBe('blob:reconnected-v3');

    controller.dispose();
    expect(eventSource.listenerCount()).toBe(0);
  });

  it('keeps AppAvatarsManager, ThumbsStorage, and SharedObjectUrlCache synchronized on photo changes, touch, and invalidation', async() => {
    vi.useFakeTimers();
    const manager = new AppAvatarsManager();
    const download = vi.fn();
    const deleteFile = vi.fn().mockResolvedValue(true);
    Object.assign(manager, {
      accountNumber: 1,
      apiFileManager: {download, delete: deleteFile},
      appPeersManager: {getInputPeerById: vi.fn(() => ({_: 'inputPeerSelf'}))},
      rootScope: {addEventListener: vi.fn()}
    });
    manager.after();

    expect(manager.objectURLCache.options.maxURLs).toBe(SHARED_OBJECT_URL_CACHE_LIMITS.avatars.maxURLs);
    expect(SHARED_OBJECT_URL_CACHE_LIMITS.avatars.maxURLs).toBeGreaterThanOrEqual(1024);

    // Rejects empty 0-byte blobs without poisoning cache
    download.mockResolvedValueOnce(new Blob([]));
    await expect(manager.loadAvatar(200, {dc_id: 2, pFlags: {}, photo_id: 'p1'}, 'photo_small')).resolves.toBeUndefined();
    expect(manager.isAvatarCached(200, 'photo_small')).toBe(false);

    // Caches valid blob, then automatically invalidates when photo_id changes
    download.mockResolvedValueOnce(new Blob(['avatar-v1'])).mockResolvedValueOnce(new Blob(['avatar-v2']));
    const urlV1 = await manager.loadAvatar(200, {dc_id: 2, pFlags: {}, photo_id: 'p1'}, 'photo_small');
    expect(urlV1).toBe('blob:avatar/1');
    const urlV2 = await manager.loadAvatar(200, {dc_id: 2, pFlags: {}, photo_id: 'p2'}, 'photo_small');
    expect(urlV2).toBe('blob:avatar/2');

    // mirrorAll exports resolved string URLs
    mocks.invokeVoid.mockClear();
    const targetPort = {id: 'tab-2'};
    manager.mirrorAll(targetPort);
    expect(mocks.invokeVoid).toHaveBeenCalledWith('mirror', {
      name: 'avatars',
      value: {200: {photo_small: 'blob:avatar/2'}},
      accountNumber: 1
    }, targetPort);

    // invalidateAvatar with dropDiskCache purges memory + disk cache
    await manager.invalidateAvatar(200, 'photo_small', 'blob:avatar/2', {
      dropDiskCache: true,
      photo: {photo_id: 'p2'}
    });
    expect(manager.isAvatarCached(200, 'photo_small')).toBe(false);
    expect(deleteFile).toHaveBeenCalledWith('peerPhoto_p2_small');

    // ThumbsStorage conditional invalidation ignores stale URLs and clears matching ones
    const thumbs = new ThumbsStorage();
    thumbs.accountNumber = 1;
    const doc = {_: 'document', id: 'doc-1'};
    thumbs.setCacheContextURL(doc, '', 'blob:thumb/live', 100);
    thumbs.invalidateMediaCacheContext(doc, '', 'blob:thumb/stale');
    expect(thumbs.getCacheContext(doc, '').url).toBe('blob:thumb/live');
    thumbs.invalidateMediaCacheContext(doc, '', 'blob:thumb/live');
    expect(thumbs.getCacheContext(doc, '').url).toBe('');

    // touchSharedObjectURLs refreshes LRU order by URL string so hot entries survive eviction
    const localRegistry = new ObjectUrlRegistry({
      createObjectURL: vi.fn((blob) => `blob:lru/${blob.size}`),
      revokeObjectURL: vi.fn()
    }, 0);
    const evicted = [];
    const lruCache = new SharedObjectUrlCache({
      getOwner: (key) => `test:${key}`,
      maxURLs: 2,
      maxBytes: 1024,
      onEvict: (key) => evicted.push(key)
    }, localRegistry);
    const first = lruCache.create('hot-pinned', new Blob(['aa'])).url;
    lruCache.create('cold-entry', new Blob(['bbb']));
    touchSharedObjectURLs([first]);
    lruCache.create('newest-entry', new Blob(['cccc']));
    expect(evicted).toEqual(['cold-entry']);
    localRegistry.dispose();
  });

  it('preserves avatars and icon thumbs in CacheStorage past short media TTL and under quota pressure', async() => {
    expect(isPersistentIconOrAvatarRequest('https://app.local/peerPhoto_123_small')).toBe(true);
    expect(isPersistentIconOrAvatarRequest('https://app.local/stickerSetThumb_99_1')).toBe(true);
    expect(isPersistentIconOrAvatarRequest('https://app.local/document_999')).toBe(false);

    const nowSeconds = Math.floor(Date.now() / 1000);
    const tenDaysAgo = nowSeconds - 10 * oneDayInSeconds;
    const twoDaysAgo = nowSeconds - 2 * oneDayInSeconds;

    const storedEntries = new Map([
      ['/peerPhoto_1_small', new Response('a', {headers: {[HTTPHeaderNames.cachedTime]: String(tenDaysAgo), [HTTPHeaderNames.contentLength]: '5000'}})],
      ['/document_old_video', new Response('b', {headers: {[HTTPHeaderNames.cachedTime]: String(tenDaysAgo), [HTTPHeaderNames.contentLength]: '500000'}})],
      ['/document_recent_video', new Response('c', {headers: {[HTTPHeaderNames.cachedTime]: String(twoDaysAgo), [HTTPHeaderNames.contentLength]: '900000'}})]
    ]);

    const fakeCache = {
      keys: vi.fn(async() => [...storedEntries.keys()].map((path) => ({url: `https://app.local${path}`}))),
      match: vi.fn(async(req) => storedEntries.get(new URL(req.url).pathname)),
      delete: vi.fn(async(req) => storedEntries.delete(new URL(req.url).pathname))
    };

    const emptyCache = {
      keys: vi.fn(async() => []),
      match: vi.fn(async() => undefined),
      delete: vi.fn(async() => false)
    };
    const openSpy = vi.spyOn(CacheStorageController.prototype, 'openDatabase').mockImplementation(function() {
      return Promise.resolve(this.dbName === 'cachedFiles' ? fakeCache : emptyCache);
    });
    const canUseSpy = vi.spyOn(CacheStorageController, 'canUseCacheStorage').mockReturnValue(true);
    mocks.commonSettings = {
      cacheTTL: oneWeekInSeconds, // 7 days
      cacheSize: 10000 // tight quota: enough for avatar (5000) but not video (900000)
    };

    await clearOldCacheInWatchedStorages({onStorageError: vi.fn()});

    // Old regular document (>7d) evicted by TTL; recent large video evicted by quota;
    // 10-day-old avatar preserved past 7-day media TTL and prioritized over large media!
    expect(storedEntries.has('/document_old_video')).toBe(false);
    expect(storedEntries.has('/document_recent_video')).toBe(false);
    expect(storedEntries.has('/peerPhoto_1_small')).toBe(true);

    openSpy.mockRestore();
    canUseSpy.mockRestore();
  });
});
