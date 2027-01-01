import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {joinDeepPath} from '@helpers/object/setDeepProperty';
import {createMirrorHub} from '@lib/apiManagerProxy/mirrorHub';
import {createOnMirrorTask, createProcessMirrorTaskMap, mirrorMethods} from '@lib/apiManagerProxy/mirrors';
import {cacheAndBatchingMethods} from '@lib/apiManagerProxy/cacheAndBatching';
import {workerMethods} from '@lib/apiManagerProxy/workers';
import {createPeersStore} from '@stores/peers';
import {createDialogsStore} from '@stores/dialogs';
import {createAppStateSource} from '@stores/appStateSource';
import {createCommunitiesStore} from '@stores/communities';
import {createHistoryStoragesStore} from '@stores/historyStorages';
import {
  getLockScreenPort,
  getNavigationPort,
  registerLockScreenPort,
  registerNavigationPort
} from '@lib/uiHostPort';
import {
  getCallAudioAssetPort,
  getCallDevicePreferencesPort,
  getGroupCallAudioAssetPort,
  getPttControllerPort,
  registerCallAudioAssetPort,
  registerCallDevicePreferencesPort,
  registerGroupCallAudioAssetPort,
  registerPttControllerPort
} from '@lib/calls/ports';
import {
  getUserPreferencesPort,
  registerUserPreferencesPort
} from '@lib/userPreferencesPort';
import {changeAccount} from '@lib/accounts/changeAccount';
import getStream from '@lib/calls/helpers/getStream';
import getAudioConstraints from '@lib/calls/helpers/getAudioConstraints';
import getVideoConstraints from '@lib/calls/helpers/getVideoConstraints';
import {getUserStream} from '@lib/calls/p2P/utils';
import CallInstanceBase from '@lib/calls/callInstanceBase';
import AppSpellcheckManager from '@appManagers/appSpellcheckManager';
import {AppManagersManager} from '@appManagers/appManagersManager';
import rootScope from '@lib/rootScope';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';

function createTestProxy() {
  const mirrorHub = createMirrorHub();
  const proxy = Object.assign(Object.create(null), mirrorMethods, cacheAndBatchingMethods, workerMethods, {
    mirrorHub,
    mirrors: mirrorHub.mirrors,
    avatarPhotoIds: {},
    closeMTProtoWorker: vi.fn(),
    dispatchUserAuth: vi.fn(),
    setAppConfig: vi.fn(),
    setConfig: vi.fn()
  });
  proxy.processMirrorTaskMap = createProcessMirrorTaskMap(proxy);
  proxy.onMirrorTask = createOnMirrorTask(proxy);
  return {mirrorHub, proxy};
}

describe('backend -> UI decoupling: proxy-owned mirrors and synchronous store sync', () => {
  it('keeps peers mirror and peersStore strictly identical and synchronous within the same tick', () => {
    const {mirrorHub, proxy} = createTestProxy();
    const peersStore = createPeersStore({peers: mirrorHub.mirrors.peers});
    const unsub = mirrorHub.subscribe('peers', (change) => peersStore.notifyExternal(change));

    const peerId = 42;
    const observed = [];
    const accessor = peersStore.getPeerAccessor(peerId);
    const unsubAccessor = accessor.subscribe((peer) => {
      observed.push({
        storePeer: peersStore.getPeer(peerId),
        proxyPeer: proxy.getPeer(peerId),
        accessorPeer: peer
      });
    });

    const onCacheUpdate = (updatedPeerId) => {
      if(updatedPeerId === peerId) {
        observed.push({
          event: 'peer_cache_update',
          storePeer: peersStore.getPeer(peerId),
          proxyPeer: proxy.getPeer(peerId)
        });
      }
    };
    rootScope.addEventListener('peer_cache_update', onCacheUpdate);

    try {
      proxy.onMirrorTask({
        name: 'peers',
        key: String(peerId),
        value: {_: 'user', id: peerId, first_name: 'Alice'},
        accountNumber: getCurrentAccount()
      });

      expect(peersStore.getPeers()).toBe(proxy.mirrors.peers);
      expect(observed.length).toBe(2);
      expect(observed[0].storePeer).toBe(observed[0].proxyPeer);
      expect(observed[0].accessorPeer).toBe(observed[0].proxyPeer);
      expect(observed[0].proxyPeer.first_name).toBe('Alice');
      expect(observed[1].event).toBe('peer_cache_update');
      expect(observed[1].storePeer).toBe(observed[1].proxyPeer);
    } finally {
      unsub();
      unsubAccessor();
      rootScope.removeEventListener('peer_cache_update', onCacheUpdate);
    }
  });

  it('keeps dialogs, dialogLists, and late-subscribed dialogsStore synchronous without duplicating data', () => {
    const {mirrorHub, proxy} = createTestProxy();
    const accountNumber = getCurrentAccount();

    // Mirror a topic BEFORE dialogsStore is created (simulating early worker traffic)
    proxy.onMirrorTask({
      name: 'dialogLists',
      key: 'topics:-100_7',
      value: {_: 'forumTopic', id: 7, peerId: -100, title: 'General', index_0: 10},
      accountNumber
    });

    const dialogsStore = createDialogsStore({
      dialogs: mirrorHub.mirrors.dialogs,
      extras: mirrorHub.mirrors.dialogLists
    });
    const unsubDialogs = mirrorHub.subscribe('dialogs', (change) => dialogsStore.notifyDialogsChange(change));
    const unsubLists = mirrorHub.subscribe('dialogLists', (change) => dialogsStore.notifyDialogListsChange(change));

    try {
      // Late-subscribed store immediately indexes pre-existing topics
      expect(dialogsStore.getForumTopic(-100, 7)?.title).toBe('General');
      expect(dialogsStore.getForumTopics(-100)).toHaveLength(1);
      expect(proxy.getForumTopic(-100, 7)).toBe(dialogsStore.getForumTopic(-100, 7));

      const seen = [];
      const unsubDialog = dialogsStore.getDialogAccessor(99).subscribe((dialog) => {
        seen.push({
          storeDialog: dialogsStore.getDialog(99),
          proxyDialog: proxy.getDialog(99),
          accessorDialog: dialog
        });
      });

      proxy.onMirrorTask({
        name: 'dialogs',
        key: '99',
        value: {_: 'dialog', peerId: 99, top_message: 5, index_0: 100},
        accountNumber
      });

      unsubDialog();
      expect(dialogsStore.getDialogs()).toBe(proxy.mirrors.dialogs);
      expect(seen).toHaveLength(1);
      expect(seen[0].storeDialog).toBe(seen[0].proxyDialog);
      expect(seen[0].accessorDialog).toBe(seen[0].proxyDialog);
    } finally {
      unsubDialogs();
      unsubLists();
    }
  });

  it('keeps state, communities, historyStorages, and fullPeers mirrors synchronous without second copies', async() => {
    const {mirrorHub, proxy} = createTestProxy();
    const accountNumber = getCurrentAccount();

    const stateSource = createAppStateSource({state: mirrorHub.mirrors.state});
    const unsubState = mirrorHub.subscribe('state', ({paths}) => stateSource.notifyExternal(paths));

    const communitiesStore = createCommunitiesStore({
      dialogs: mirrorHub.mirrors.communityDialogs,
      fulls: mirrorHub.mirrors.communityFull,
      requests: mirrorHub.mirrors.communityPeerLinkRequests,
      getPeers: () => mirrorHub.mirrors.peers,
      getJoinedCommunityIds: () => mirrorHub.mirrors.state.joinedCommunityIds
    });
    const unsubCommunity = mirrorHub.subscribe('communityFull', () => communitiesStore.notifyExternal());

    const historyStore = createHistoryStoragesStore({backingMap: mirrorHub.mirrors.historyStorages});
    const unsubHistory = mirrorHub.subscribe('historyStorage', (ev) => historyStore.handleExternal(ev));

    try {
      let stateSeen;
      const unsubStateSub = stateSource.subscribe((snapshot) => {
        stateSeen = {snapshot, proxyState: proxy.getState()};
      });
      proxy.applyStateSnapshot({authState: {_: 'authStateSignedIn'}, joinedCommunityIds: [5]});
      unsubStateSub();
      expect(stateSource.getSnapshot()).toBe(proxy.getState());
      expect(stateSeen.snapshot).toBe(stateSeen.proxyState);
      expect(proxy.getState().authState._).toBe('authStateSignedIn');

      proxy.onMirrorTask({
        name: 'communityFull',
        key: '5',
        value: {_: 'communityFull', id: 5, peer_link_requests_pending: 3},
        accountNumber
      });
      expect(communitiesStore.getCommunityFulls()).toBe(proxy.mirrors.communityFull);
      expect(communitiesStore.getCommunityFulls()[5].peer_link_requests_pending).toBe(3);

      const historyAccessor = historyStore.getAccessor('peer_1');
      let historyRevisionSeen = 0;
      const unsubHistorySub = historyAccessor.subscribe(() => {
        historyRevisionSeen++;
      });
      proxy.onMirrorTask({
        name: 'historyStorage',
        key: joinDeepPath('peer_1', 'count'),
        value: 12,
        accountNumber
      });
      unsubHistorySub();
      expect(historyStore.get('peer_1')).toBe(proxy.mirrors.historyStorages.peer_1);
      expect(historyStore.get('peer_1').count).toBe(12);
      expect(historyRevisionSeen).toBe(1);

      proxy.clearAllHistoryStorages();
      expect(historyStore.get('peer_1').count).toBeNull();

      // fullPeers mirror read via cacheAndBatching without @stores/fullPeers
      proxy.mirrors.fullPeers[77] = {_: 'userFull', id: 77, about: 'cached'};
      const resolved = await proxy.getCachedFullPeerRpc({name: 'appProfileManager', method: 'getCachedFullUser', args: [77]}, 77);
      expect(resolved).toBe(proxy.mirrors.fullPeers[77]);
      proxy.invalidateCachedFullPeerRpc(accountNumber, 77);
      expect(proxy.getCachedFullPeer(77)).toBeUndefined();
    } finally {
      unsubState();
      unsubCommunity();
      unsubHistory();
      communitiesStore.dispose();
    }
  });
});

describe('backend -> UI decoupling: early lock/reload ports fail loudly when unregistered', () => {
  it('throws loudly when navigation or lock screen ports are not registered', () => {
    expect(() => getNavigationPort()).toThrow(/Navigation port has not been registered/);
    expect(() => getLockScreenPort()).toThrow(/Lock screen port has not been registered/);
    expect(() => changeAccount(2)).toThrow(/Navigation port has not been registered/);

    const {proxy} = createTestProxy();
    expect(() => proxy.onLoggedOut(1)).toThrow(/Navigation port has not been registered/);
  });

  it('routes reload, navigateToUrl, lock, and unlock through registered ports and restores loud failure on unregister', () => {
    const reload = vi.fn();
    const navigateToUrl = vi.fn();
    const lock = vi.fn();
    const unlock = vi.fn();

    const unregisterNav = registerNavigationPort({reload, navigateToUrl});
    const unregisterLock = registerLockScreenPort({lock, unlock});

    try {
      changeAccount(2);
      expect(reload).toHaveBeenCalledTimes(1);
      expect(reload.mock.calls[0][0]).toBeInstanceOf(URL);
      expect(reload.mock.calls[0][0].searchParams.get('account')).toBe('2');

      getNavigationPort().navigateToUrl('https://example.test');
      expect(navigateToUrl).toHaveBeenCalledWith('https://example.test');

      getLockScreenPort().lock();
      getLockScreenPort().unlock();
      expect(lock).toHaveBeenCalledTimes(1);
      expect(unlock).toHaveBeenCalledTimes(1);
    } finally {
      unregisterNav();
      unregisterLock();
    }

    expect(() => getNavigationPort()).toThrow(/Navigation port has not been registered/);
    expect(() => getLockScreenPort()).toThrow(/Lock screen port has not been registered/);
  });
});

describe('backend -> UI decoupling: call device preferences port and stale-device recovery', () => {
  let originalMediaDevices;
  let originalAudio;
  let unregisterDevicePrefs;

  beforeEach(() => {
    originalMediaDevices = navigator.mediaDevices;
    originalAudio = globalThis.Audio;
  });

  afterEach(() => {
    unregisterDevicePrefs?.();
    unregisterDevicePrefs = undefined;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      writable: true,
      value: originalMediaDevices
    });
    globalThis.Audio = originalAudio;
  });

  it('throws loudly when call ports are not registered', () => {
    // Clear any port registered by transitively imported stores during module load
    registerCallDevicePreferencesPort({getPrefs: () => ({}), clearStaleDevice: () => {}})();
    expect(() => getCallDevicePreferencesPort()).toThrow(/Call device preferences port has not been registered/);
    expect(() => getAudioConstraints()).toThrow(/Call device preferences port has not been registered/);
    expect(() => getVideoConstraints()).toThrow(/Call device preferences port has not been registered/);
    expect(() => getCallAudioAssetPort()).toThrow(/Call audio asset port has not been registered/);
    expect(() => getGroupCallAudioAssetPort()).toThrow(/Group call audio asset port has not been registered/);
    expect(() => getPttControllerPort()).toThrow(/PTT controller port has not been registered/);
  });

  it('reads device preferences via the port and performs incremental stale-device recovery in getStream', async() => {
    const prefs = {
      microphoneId: 'mic-good',
      cameraId: 'cam-stale',
      speakerId: 'spk-1',
      noiseSuppression: false
    };
    const cleared = [];
    unregisterDevicePrefs = registerCallDevicePreferencesPort({
      getPrefs: () => prefs,
      clearStaleDevice: (kind) => {
        cleared.push(kind);
        prefs[kind] = '';
      }
    });

    expect(getAudioConstraints().deviceId).toEqual({exact: 'mic-good'});
    expect(getVideoConstraints().deviceId).toEqual({exact: 'cam-stale'});

    // CallInstanceBase reads speakerId through the port
    globalThis.Audio = class FakeAudio {
      constructor() {
        this.autoplay = false;
        this.volume = 1;
      }
      play() {
        return Promise.resolve();
      }
    };
    const base = new CallInstanceBase();
    expect(base.outputDeviceId).toBe('spk-1');
    base.player.remove();

    // Case 1: camera is stale, mic is good -> clears cameraId only, keeps microphoneId
    const fakeTrack = {enabled: true};
    const fakeStream = {getTracks: () => [fakeTrack]};
    const getUserMedia = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('bad cam'), {name: 'OverconstrainedError'}))
      .mockResolvedValueOnce(fakeStream);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      writable: true,
      value: {getUserMedia, getSupportedConstraints: () => ({})}
    });

    const stream = await getStream({
      audio: {deviceId: {exact: 'mic-good'}},
      video: {deviceId: {exact: 'cam-stale'}}
    }, false);
    expect(stream).toBe(fakeStream);
    expect(cleared).toEqual(['cameraId']);
    expect(prefs.cameraId).toBe('');
    expect(prefs.microphoneId).toBe('mic-good');
    expect(getUserMedia).toHaveBeenCalledTimes(2);

    // Case 2: both devices stale -> clears both and retries on OS defaults
    cleared.length = 0;
    prefs.cameraId = 'cam-dead';
    prefs.microphoneId = 'mic-dead';
    const getUserMedia2 = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('both bad'), {name: 'NotFoundError'}))
      .mockRejectedValueOnce(Object.assign(new Error('mic also bad'), {name: 'NotFoundError'}))
      .mockResolvedValueOnce(fakeStream);
    navigator.mediaDevices.getUserMedia = getUserMedia2;

    const stream2 = await getStream({
      audio: {deviceId: {exact: 'mic-dead'}},
      video: {deviceId: {exact: 'cam-dead'}}
    });
    expect(stream2).toBe(fakeStream);
    expect(cleared).toEqual(['microphoneId', 'cameraId']);
    expect(prefs.microphoneId).toBe('');
    expect(prefs.cameraId).toBe('');
    expect(getUserMedia2).toHaveBeenCalledTimes(3);

    // P2P getUserStream reads preferences from the same port
    prefs.cameraId = 'cam-p2p';
    const getUserMedia3 = vi.fn().mockResolvedValue(fakeStream);
    navigator.mediaDevices.getUserMedia = getUserMedia3;
    await getUserStream('video');
    expect(getUserMedia3).toHaveBeenCalledWith({audio: false, video: {deviceId: {exact: 'cam-p2p'}}});
  });

  it('registers and unregisters call audio asset and PTT controller ports', () => {
    const getCallAsset = vi.fn();
    const getGroupAsset = vi.fn();
    const createPtt = vi.fn();
    const u1 = registerCallAudioAssetPort(getCallAsset);
    const u2 = registerGroupCallAudioAssetPort(getGroupAsset);
    const u3 = registerPttControllerPort(createPtt);
    try {
      expect(getCallAudioAssetPort()).toBe(getCallAsset);
      expect(getGroupCallAudioAssetPort()).toBe(getGroupAsset);
      expect(getPttControllerPort()).toBe(createPtt);
    } finally {
      u1();
      u2();
      u3();
    }
    expect(() => getCallAudioAssetPort()).toThrow(/Call audio asset port has not been registered/);
    expect(() => getGroupCallAudioAssetPort()).toThrow(/Group call audio asset port has not been registered/);
    expect(() => getPttControllerPort()).toThrow(/PTT controller port has not been registered/);
  });
});

describe('backend -> UI decoupling: userPreferencesPort and AppManagersManager worker port injection', () => {
  it('throws loudly when userPreferencesPort is unregistered and injects preferences explicitly into AppSpellcheckManager', () => {
    // Clear any port registered by transitively imported modules during module load
    registerUserPreferencesPort({})();
    expect(() => getUserPreferencesPort()).toThrow(/User preferences port has not been registered/);

    const store = {
      getNamespace: vi.fn(() => ({enabled: false, languages: ['en-US']})),
      setNamespace: vi.fn()
    };
    const unregister = registerUserPreferencesPort(store);
    try {
      expect(getUserPreferencesPort()).toBe(store);
      const manager = new AppSpellcheckManager({prefs: store});
      expect(manager.isEnabled()).toBe(false);
      expect(manager.getSnapshot().languages).toEqual(['en-US']);
    } finally {
      unregister();
    }
    expect(() => getUserPreferencesPort()).toThrow(/User preferences port has not been registered/);
  });

  it('requires lottie threaded worker port to be injected into AppManagersManager', () => {
    const mgr = new AppManagersManager();
    expect(mgr.threadedSharedWorkers.crypto).toBeDefined();
    expect(mgr.threadedSharedWorkers.lottie).toBeUndefined();

    const fakePort = {attachPort: vi.fn()};
    mgr.registerThreadedWorkerPort('lottie', fakePort, 2);
    expect(mgr.threadedSharedWorkers.lottie.superMessagePort).toBe(fakePort);
    expect(mgr.threadedSharedWorkers.lottie.threads).toBe(2);
  });
});
