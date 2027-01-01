import {afterEach, describe, expect, it, vi} from 'vitest';
import backend, {
  BACKEND_CONTRACT,
  BACKEND_DOMAINS,
  BACKEND_EVENTS,
  createAccountRef,
  getActiveProvider,
  hasActiveProvider,
  isAccountRef,
  registerProvider,
  resetProviders,
  setActiveProvider,
  unregisterProvider,
  validateProvider
} from '@backend';
import {AuthAction, AuthMethod} from '@backend/contract/auth';
import {NULL_PEER_ID} from '@backend/constants';
import {createMemoryProvider} from '@/backends/memory';
import {ConnectionState} from '@backend/model/kinds';
import {createTelegramAccountRef, createTelegramProvider} from '@/backends/telegram/index';
import {createManagerService, getTelegramProxy, getTelegramRootScope, setTelegramProxy, setTelegramRootScope} from '@/backends/telegram/transport';
import host from '@/host';
import {setHistorySource, setHostProxy} from '@/host/runtime';
import {uiEvents, UI_EVENTS} from '@/ui/uiEvents';
import ListenerSetter from '@helpers/listenerSetter';
import apiManagerProxy, {createTelegramHistorySource} from '@lib/apiManagerProxy';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import rootScope from '@lib/rootScope';

function withMethod(provider, domain, method, implementation) {
  return {
    ...provider,
    createService(name, context) {
      const service = provider.createService(name, context);
      return name === domain ? {...service, [method]: implementation} : service;
    }
  };
}

describe('backend contract & Telegram provider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetProviders();
    registerProvider(createTelegramProvider(), {activate: true});
  });

  it('has no catch-all Proxy and no backend.managers escape hatch', () => {
    expect(backend.managers).toBeUndefined();
    expect(backend.nonExistentDomain).toBeUndefined();
    expect(backend.messages.nonExistentMethod).toBeUndefined();
  });

  it('routes default, forAccount and all calls with identical worker payloads', async() => {
    const invokeSpy = vi.spyOn(MTProtoMessagePort.prototype, 'invoke').mockResolvedValue('ok');

    const initial = await backend.auth.getStep();
    const recovery = await backend.auth.start({method: AuthMethod.EMAIL_RECOVER});
    expect(await backend.auth.submit({stepId: initial.stepId, payload: {code: '123456'}})).toBe(recovery);
    expect(await backend.auth.requestAction({stepId: initial.stepId, action: AuthAction.BACK_TO_PASSWORD})).toBe(recovery);
    expect(invokeSpy).not.toHaveBeenCalled();

    await backend.messages.get({peerId: 123, messageId: 456});
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'appMessagesManager',
      method: 'getMessageByPeer',
      args: [123, 456],
      accountNumber: 1
    }, false);

    await backend.forAccount(3).peers.get(789);
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'appPeersManager',
      method: 'getPeer',
      args: [789],
      accountNumber: 3
    }, false);

    await backend.all.session.stop();
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'networkerFactory',
      method: 'stopAll',
      args: [],
      accountNumber: undefined
    }, false);
  });

  it('instantiates services lazily per domain and caches them per view', () => {
    const provider = createMemoryProvider();
    registerProvider(provider, {activate: true});
    const createService = vi.spyOn(provider, 'createService');

    const first = backend.messages;
    const second = backend.messages;
    expect(first).toBe(second);
    expect(createService).toHaveBeenCalledExactlyOnceWith('messages', {accountNumber: undefined, all: false});

    const acct2 = backend.forAccount(2).messages;
    expect(acct2).not.toBe(first);
    expect(createService).toHaveBeenCalledTimes(2);
    expect(createService).toHaveBeenLastCalledWith('messages', {accountNumber: 2, all: false});
    expect(backend.forAccount('default').messages).not.toBe(first);
    expect(backend.forAccount('all')).not.toBe(backend.all);
    expect(backend.forAccount('1')).not.toBe(backend.forAccount(1));
  });

  it('rejects missing core methods, declared feature methods and peeks', () => {
    const withoutMethod = (domain, method) => withMethod(createTelegramProvider(), domain, method, undefined);
    expect(() => validateProvider(withoutMethod('messages', 'sendText'))).toThrow(/domain "messages".*sendText/i);
    expect(() => registerProvider(withoutMethod('stories', 'getAllStories'))).toThrow(/domain "stories".*getAllStories/i);
    expect(() => validateProvider(withoutMethod('peers', 'peek'))).toThrow(/domain "peers".*peek/i);
  });

  it('rejects misplaced service methods and methods with undeclared features', () => {
    const memory = createMemoryProvider();
    const telegram = createTelegramProvider();
    const files = withMethod(memory, 'files', 'getPhoto', telegram.createService('files', {accountNumber: 1}).getPhoto);
    const users = withMethod(memory, 'users', 'getMyId', memory.createService('session', {accountNumber: 1}).getMyId);
    expect(() => registerProvider(files)).toThrow(/files.*getPhoto.*files.lookup/);
    expect(() => registerProvider(users)).toThrow(/users.*getMyId/);
  });

  it('requires events, feature constants and the model of each declared feature', () => {
    const memory = createMemoryProvider();
    expect(() => validateProvider({...memory, events: undefined})).toThrow(/events bus/i);
    expect(() => validateProvider({...createTelegramProvider(), constants: {}})).toThrow(/constants is missing required key/i);
    expect(() => validateProvider({...memory, features: [...memory.features, 'stories']}))
    .toThrow(/story \(missing domain for feature "stories"\)/i);
  });

  it('throws on every peek when proxy or rootScope is unregistered, and reads the registered snapshots', () => {
    const prevProxy = getTelegramProxy();
    const prevRootScope = getTelegramRootScope();
    try {
      setTelegramProxy(null);
      setTelegramRootScope(null);
      for(const domain of BACKEND_DOMAINS) {
        const contract = BACKEND_CONTRACT[domain];
        const peekNames = contract.methodNames.filter((name) => contract.methods[name].kind === 'peek');
        if(!peekNames.length) {
          continue;
        }
        const service = backend[domain];
        for(const peekName of peekNames) {
          expect(
            () => service[peekName](123, 1),
            `${domain}.${peekName} must throw when unregistered`
          ).toThrow(/is not registered/i);
        }
      }

      setTelegramProxy(prevProxy);
      setTelegramRootScope(prevRootScope);
      expect(backend.peers.peek(999999999)).toBeUndefined();
      expect(backend.peers.peek(-999999999)).toBeUndefined();
      expect(backend.dialogs.peek(999999999)).toBeUndefined();
      expect(backend.profile.peekFull(999999999)).toBeUndefined();
      expect(backend.messages.peek(999999999, 1)).toBeUndefined();
      expect(backend.messages.peekAlbum('missing-group')).toEqual([]);
      expect(host.tabs.peekAllStates()).toEqual([]);
      expect(host.tabs.peekOpenCount()).toBe(0);
      expect(backend.session.peekMyId()).toBe(NULL_PEER_ID);
      expect(backend.session.peekPremium()).toBe(false);
      expect(backend.session.peekConnectionStatus()).toEqual({status: ConnectionState.CONNECTING, offline: false});
    } finally {
      setTelegramProxy(prevProxy);
      setTelegramRootScope(prevRootScope);
    }
  });

  it('throws on host peeks when host proxy is unregistered', () => {
    try {
      setHostProxy(null);
      setHistorySource(null);
      expect(() => host.tabs.peekAllStates()).toThrow(/is not registered/i);
      expect(() => host.tabs.peekOpenCount()).toThrow(/is not registered/i);
      expect(() => host.tabs.peekState()).toThrow(/is not registered/i);
      expect(() => host.tabs.peekHasOpenFor(1)).toThrow(/is not registered/i);
      expect(() => host.tabs.peekPreviousAppVersion()).toThrow(/is not registered/i);
      expect(() => host.workers.peekIsServiceWorkerOnline()).toThrow(/is not registered/i);
      expect(() => host.workers.peekHasServiceWorkerDownloads()).toThrow(/is not registered/i);
      expect(() => host.objectUrls.release({owner: 'o', url: 'blob:x'})).toThrow(/is not registered/i);
      expect(() => host.caches.peekThumbContext({_: 'photo', id: 1})).toThrow(/is not registered/i);
      expect(() => host.caches.peekStickerThumb('1', 0)).toThrow(/is not registered/i);
      expect(() => host.caches.loadAvatar(1, {}, 'photo_small')).toThrow(/is not registered/i);
      expect(() => host.push.isRegistered()).toThrow(/is not registered/i);
      expect(() => host.security.isLocked()).toThrow(/is not registered/i);
      expect(() => host.state.peek()).toThrow(/is not registered/i);
      expect(() => host.state.peekCommonSettings()).toThrow(/is not registered/i);
      expect(() => host.state.loadCurrentAccount()).toThrow(/is not registered/i);
      expect(() => host.history.peekStorages()).toThrow(/is not registered/i);
      expect(() => host.history.peekDialogLists()).toThrow(/is not registered/i);
    } finally {
      setHostProxy(apiManagerProxy);
      setHistorySource(createTelegramHistorySource(apiManagerProxy));
    }
  });

  it('dispatches backend events synchronously in order, supports unsubscribe and ListenerSetter, and filters per account', () => {
    const other = backend.forAccount(2);
    const otherUpdates = [];
    const stop = other.events.on(BACKEND_EVENTS.PEER_FULL_UPDATE, (id) => otherUpdates.push(id));
    const order = [];
    const unsub1 = backend.events.on(BACKEND_EVENTS.PEER_FULL_UPDATE, (peerId) => order.push(`on1:${peerId}`));
    const ls = new ListenerSetter();
    ls.own(backend.events.on(BACKEND_EVENTS.PEER_FULL_UPDATE, (peerId) => order.push(`ls:${peerId}`)));
    const unsub2 = backend.events.on(BACKEND_EVENTS.PEER_FULL_UPDATE, (peerId) => order.push(`on2:${peerId}`));

    // Direct synchronous dispatch via rootScope (account 1)
    apiManagerProxy.dispatchEvent('event', {name: 'peer_full_update', args: [42], accountNumber: 1});
    expect(order).toEqual(['on1:42', 'ls:42', 'on2:42']);

    // Per-account filtering: non-common event from account 2 must not fire on account 1
    order.length = 0;
    apiManagerProxy.dispatchEvent('event', {name: 'peer_full_update', args: [99], accountNumber: 2});
    expect(order).toEqual([]);

    expect(otherUpdates).toEqual([99]);
    stop();
    apiManagerProxy.dispatchEvent('event', {name: 'user_auth', args: [{id: 1234}], accountNumber: 2});
    expect(other.session.peekMyId()).toBe(1234);
    expect(backend.session.peekMyId()).not.toBe(1234);
    apiManagerProxy.dispatchEvent('event', {name: 'premium_toggle_private', args: [{isPremium: true}], accountNumber: 2});
    expect(other.session.peekPremium()).toBe(true);
    expect(backend.session.peekPremium()).toBe(false);
    const peers = [];
    const unsubscribe = other.peers.subscribe(({peerId}) => peers.push(peerId));
    apiManagerProxy.onMirrorTask({name: 'peers', key: '44', value: {id: 44}, accountNumber: 2});
    expect(other.peers.peek(44)).toEqual({id: 44});
    expect(backend.peers.peek(44)).toBeUndefined();
    expect(peers).toEqual([44]);
    unsubscribe();
    apiManagerProxy.dispatchEvent('event', {name: 'state_cleared', args: [], accountNumber: 2});
    expect(other.session.peekMyId()).toBe(NULL_PEER_ID);
    expect(other.session.peekPremium()).toBe(false);
    expect(other.peers.peek(44)).toBeUndefined();

    // Common event from account 2 must still fire
    const commonReceived = [];
    const unsubCommon = backend.events.on(BACKEND_EVENTS.SETTINGS_UPDATED, (payload) => commonReceived.push(payload));
    apiManagerProxy.dispatchEvent('event', {name: 'settings_updated', args: [{key: 'settings.test'}], accountNumber: 2});
    expect(commonReceived).toEqual([{key: 'settings.test'}]);
    unsubCommon();

    // Unsubscribe via returned fn and ListenerSetter.removeAll
    unsub1();
    unsub1(); // idempotent
    ls.removeAll();
    order.length = 0;
    rootScope.dispatchEventSingle('peer_full_update', 77);
    expect(order).toEqual(['on2:77']);
    expect(backend.events.emit).toBeUndefined();
    expect(backend.events.emitLocal).toBeUndefined();
    expect(backend.events.once).toBeUndefined();
    unsub2();
  });

  it('supports uiEvents bus with on/emit/unsubscribe and ListenerSetter', () => {
    const seen = [];
    const unsub = uiEvents.on(UI_EVENTS.RIGHT_SIDEBAR_TOGGLE, (arg) => seen.push(`on:${arg}`));
    const ls = new ListenerSetter();
    ls.add(uiEvents)(UI_EVENTS.RIGHT_SIDEBAR_TOGGLE, (arg) => seen.push(`ls:${arg}`));

    uiEvents.emit(UI_EVENTS.RIGHT_SIDEBAR_TOGGLE, 'dark');
    expect(seen).toEqual(['on:dark', 'ls:dark']);

    unsub();
    ls.removeAll();
    seen.length = 0;
    uiEvents.emit(UI_EVENTS.RIGHT_SIDEBAR_TOGGLE, 'light');
    expect(seen).toEqual([]);
  });

  it('retains fullPeers across snapshots, keeps entries beyond 250, and isolates background accounts', () => {
    apiManagerProxy.invalidateCachedFullPeerRpc(undefined, undefined);
    for(let i = 1; i <= 260; ++i) {
      apiManagerProxy.setMirroredFullPeer(i, {id: i});
    }
    expect(backend.profile.peekFull(1)).toEqual({id: 1});
    expect(backend.profile.peekFull(260)).toEqual({id: 260});

    apiManagerProxy.onMirrorTask({name: 'fullPeers', value: {42: {id: 42}}, accountNumber: 1});
    expect(backend.profile.peekFull(1)).toBeUndefined();
    expect(backend.profile.peekFull(42)).toEqual({id: 42});

    apiManagerProxy.onMirrorTask({name: 'fullPeers', key: '99', value: {id: 99}, accountNumber: 2});
    expect(backend.profile.peekFull(99)).toBeUndefined();

    apiManagerProxy.onMirrorTask({name: 'fullPeers', value: {77: {id: 77}}, accountNumber: 2});
    expect(backend.profile.peekFull(42)).toEqual({id: 42});
    expect(backend.profile.peekFull(77)).toBeUndefined();
    expect(backend.forAccount(2).profile.peekFull(77)).toEqual({id: 77});
    expect(backend.forAccount(2).profile.peekFull(42)).toBeUndefined();

    apiManagerProxy.invalidateCachedFullPeerRpc(undefined, undefined);
  });

  it('requires explicit activation on registerProvider and never silently activates another provider on unregister', () => {
    resetProviders();
    expect(hasActiveProvider()).toBe(false);
    expect(() => getActiveProvider()).toThrow(/No active backend provider/i);

    const p1 = createMemoryProvider({id: 'provider-one'});
    const p2 = createMemoryProvider({id: 'provider-two'});
    registerProvider(p1);
    expect(hasActiveProvider()).toBe(false);

    registerProvider(p2, {activate: true});
    expect(getActiveProvider().id).toBe('provider-two');

    unregisterProvider('provider-two');
    expect(hasActiveProvider()).toBe(false);
    expect(() => getActiveProvider()).toThrow(/No active backend provider/i);
  });

  it('selects the provider model and supported features by opaque account reference', async() => {
    const memory = registerProvider(createMemoryProvider());
    const ref = createAccountRef({providerId: memory.id, accountId: 1});
    const plain = {providerId: memory.id, accountId: 1};
    expect(isAccountRef(ref)).toBe(true);
    expect(isAccountRef(plain)).toBe(false);
    expect(() => backend.for(plain)).toThrow(/Invalid accountRef/i);

    const view = backend.for(ref);
    expect(backend.for(ref)).toBe(view);
    expect(view.supports('stories')).toBe(false);
    expect(() => view.stories.getAllStories()).toThrow(/does not support feature "stories".*stories\.getAllStories/i);
    expect(backend.supports('stories')).toBe(true);
    setActiveProvider(memory.id);
    const message = memory.receiveMessage({peerId: 2, senderId: 2, body: 'Hello'});
    expect(backend.model.message.text(message)).toBe('Hello');
    expect(() => view.bots.getAttachMenuBots()).toThrow(/does not support feature "bots.miniApps"/);
    expect(() => view.contacts.getMentions({peerId: 2, query: '@'})).toThrow(/does not support feature "contacts"/);
    expect(() => view.messages.getTranscriptionState(message)).toThrow(/does not support feature "messages.transcribe"/);

    const invokeSpy = vi.spyOn(MTProtoMessagePort.prototype, 'invoke').mockResolvedValue('ok');
    registerProvider(createTelegramProvider(), {activate: true});
    const tgRef = createTelegramAccountRef(3);
    await backend.for(tgRef).peers.get(789);
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'appPeersManager',
      method: 'getPeer',
      args: [789],
      accountNumber: 3
    }, false);
  });

  it('maps manager arguments and results through createManagerService bindings', async() => {
    const invokeSpy = vi.spyOn(MTProtoMessagePort.prototype, 'invoke').mockResolvedValue({raw: 'value'});
    const service = createManagerService({
      withoutArgMapper: ['appPeersManager', 'getPeer', undefined, (res) => ({mapped: res.raw})],
      withArgMapper: ['appMessagesManager', 'getHistory', ({id}) => [id, 10], (res) => [res.raw]]
    }, {accountNumber: 1, all: false});

    await expect(service.withoutArgMapper(42)).resolves.toEqual({mapped: 'value'});
    expect(invokeSpy).toHaveBeenNthCalledWith(1, 'manager', {
      name: 'appPeersManager',
      method: 'getPeer',
      args: [42],
      accountNumber: 1
    }, false);

    await expect(service.withArgMapper({id: 99})).resolves.toEqual(['value']);
    expect(invokeSpy).toHaveBeenNthCalledWith(2, 'manager', {
      name: 'appMessagesManager',
      method: 'getHistory',
      args: [99, 10],
      accountNumber: 1
    }, false);
  });

  it('normalizes gifs.search result via GifsPage binding', async() => {
    const invokeSpy = vi.spyOn(MTProtoMessagePort.prototype, 'invoke');
    registerProvider(createTelegramProvider(), {activate: true});

    invokeSpy.mockResolvedValueOnce({documents: [{_: 'document', id: 9}], nextOffset: 'p2'});
    await expect(backend.gifs.search('cats', 'p1')).resolves.toEqual({
      items: [{_: 'document', id: 9}],
      nextCursor: 'p2'
    });

    invokeSpy.mockResolvedValueOnce({authorizations: [{_: 'authorization', hash: 1}], authorization_ttl_days: 90});
    await expect(backend.account.getSessions()).resolves.toEqual({
      sessions: [{_: 'authorization', hash: 1}],
      ttlDays: 90
    });

    invokeSpy.mockResolvedValueOnce({
      count: 1,
      importers: [{_: 'chatInviteImporter', user_id: 5, date: 100}],
      users: [{_: 'user', id: 5}]
    });
    await expect(backend.invites.getImporters({peerId: -100, query: 'ada'})).resolves.toEqual({
      items: [{_: 'chatInviteImporter', user_id: 5, date: 100}],
      users: [{_: 'user', id: 5}],
      total: 1
    });

    invokeSpy.mockResolvedValueOnce({
      quick_replies: [{_: 'quickReply', shortcut_id: 3, shortcut: 'hi', top_message: 10, count: 1}],
      messages: [{id: 10, message: 'Hi'}]
    });
    await expect(backend.business.getQuickReplies()).resolves.toEqual({
      items: [{shortcutId: 3, shortcut: 'hi', topMessageId: 10, count: 1}],
      messages: [{id: 10, message: 'Hi'}]
    });

    invokeSpy.mockResolvedValueOnce({
      _: 'fragment.collectibleInfo',
      purchase_date: 1700000000,
      crypto_amount: '5000000000',
      crypto_currency: 'TON',
      amount: 1000,
      currency: 'USD',
      url: 'https://fragment.com/username/ada'
    });
    await expect(backend.usernames.getCollectibleInfo({_: 'inputCollectibleUsername', username: 'ada'})).resolves.toEqual({
      purchaseDate: 1700000000,
      cryptoAmount: '5000000000',
      cryptoCurrency: 'TON',
      amount: 1000,
      currency: 'USD',
      url: 'https://fragment.com/username/ada'
    });

    invokeSpy.mockResolvedValueOnce({chats: [{id: 1}], creator_chat_ids: [1]});
    await expect(backend.communities.getParticipantJoinedChats({communityId: 5, participantId: 9})).resolves.toEqual({
      chats: [{id: 1}],
      creatorChatIds: [1]
    });

    const listeners = new Map();
    const fakeRootScope = {
      myId: 100,
      addEventListener: (name, fn) => listeners.set(name, fn),
      removeEventListener: (name, fn) => {
        if(listeners.get(name) === fn) listeners.delete(name);
      }
    };
    const prevRootScope = getTelegramRootScope();
    try {
      setTelegramRootScope(fakeRootScope);
      const seen = [];
      const off = backend.events.on(BACKEND_EVENTS.QUICK_REPLIES_UPDATE, (payload) => seen.push(payload));
      listeners.get('quick_replies_update')([{_: 'quickReply', shortcut_id: 4, shortcut: 'bye', top_message: 11, count: 2}]);
      expect(seen).toEqual([[{shortcutId: 4, shortcut: 'bye', topMessageId: 11, count: 2}]]);
      off();
      expect(listeners.has('quick_replies_update')).toBe(false);

      const insufficientSeen = [];
      const offInsuff = backend.events.on(BACKEND_EVENTS.INSUFFICIENT_STARS_FOR_MESSAGE, (payload) => insufficientSeen.push(payload));
      listeners.get('insufficent_stars_for_message')({
        requestId: 3,
        messageCount: 1,
        reservedStars: 10,
        invokeApiArgs: ['messages.sendMessage', {peer: {_: 'inputPeerUser', user_id: 42}, allow_paid_stars: 10}]
      });
      expect(insufficientSeen).toEqual([{requestId: 3, messageCount: 1, reservedStars: 10, peerId: 42}]);
      offInsuff();
    } finally {
      setTelegramRootScope(prevRootScope);
    }
  });

  it('caches communityPeerLinkRequests normalized mirror entries and preserves identity across unrelated mirror updates', () => {
    registerProvider(createTelegramProvider(), {activate: true});
    const listeners = new Map();
    const proxy = {
      mirrors: {
        communityPeerLinkRequests: {
          10: {loaded: true, totalCount: 1, requests: [{_: 'communityPeerRequest'}], nextOffset: 'c1'},
          20: {loaded: true, totalCount: 2, requests: [{_: 'communityPeerRequest'}], nextOffset: 'c2'}
        },
        communityDialogs: {}
      },
      getCommunityPeerLinkRequests(id) {
        return this.mirrors.communityPeerLinkRequests[id];
      },
      subscribeMirror(name, fn) {
        if(!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name).add(fn);
        return () => listeners.get(name).delete(fn);
      },
      addSharedObjectURLUpdateListener: () => () => {},
      addEventListener: () => {},
      removeEventListener: () => {}
    };
    const prevProxy = getTelegramProxy();
    try {
      setTelegramProxy(proxy);
      const firstAll = backend.communities.peekAllCommunityPeerLinkRequests();
      const first10 = backend.communities.peekCommunityPeerLinkRequests(10);
      const first20 = backend.communities.peekCommunityPeerLinkRequests(20);
      expect(first10).toEqual({loaded: true, items: proxy.mirrors.communityPeerLinkRequests[10].requests, total: 1, nextCursor: 'c1'});

      // Unrelated dialog update leaves both map and entry identity untouched
      proxy.mirrors.communityDialogs[10] = {unreadCount: 3};
      expect(backend.communities.peekAllCommunityPeerLinkRequests()).toBe(firstAll);
      expect(backend.communities.peekCommunityPeerLinkRequests(10)).toBe(first10);
      expect(backend.communities.peekCommunityPeerLinkRequests(20)).toBe(first20);

      // Update only community 10's requests mirror
      proxy.mirrors.communityPeerLinkRequests[10] = {loaded: true, totalCount: 0, requests: [], nextOffset: ''};
      for(const fn of listeners.get('communityPeerLinkRequests') || []) {
        fn({key: 10});
      }
      expect(backend.communities.peekCommunityPeerLinkRequests(10)).not.toBe(first10);
      expect(backend.communities.peekCommunityPeerLinkRequests(10)).toEqual({loaded: true, items: [], total: 0, nextCursor: undefined});
      expect(backend.communities.peekCommunityPeerLinkRequests(20)).toBe(first20);
    } finally {
      setTelegramProxy(prevProxy);
    }
  });
});
