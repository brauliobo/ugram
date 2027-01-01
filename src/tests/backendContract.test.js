import {readFileSync} from 'node:fs';
import {join} from 'node:path';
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
import {BACKEND_PROVIDER_CONSTANT_KEYS, NULL_PEER_ID} from '@backend/constants';
import {MODEL_FEATURES} from '@backend/model/contract.js';
import {ConnectionState} from '@backend/model/kinds';
import {createTelegramAccountRef, createTelegramProvider, TELEGRAM_FEATURES, TELEGRAM_SERVICE_BINDINGS} from '@/backends/telegram/index';
import {createManagerService, getTelegramProxy, getTelegramRootScope, setTelegramProxy, setTelegramRootScope} from '@/backends/telegram/transport';
import host from '@/host';
import {setHistorySource, setHostProxy} from '@/host/runtime';
import {uiEvents, UI_EVENTS} from '@/ui/uiEvents';
import ListenerSetter from '@helpers/listenerSetter';
import apiManagerProxy, {createTelegramHistorySource} from '@lib/apiManagerProxy';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import rootScope from '@lib/rootScope';
import {loadParser, ROOT} from '../../scripts/api-registry/extractor.mjs';

const ALIAS_MAP = {
  '@appManagers/': 'src/lib/appManagers/',
  '@lib/': 'src/lib/',
  '@/': 'src/'
};

function buildManagerFileMap() {
  const src = readFileSync(join(ROOT, 'src/lib/appManagers/createManagers.js'), 'utf8');
  const classToPath = new Map();
  for(const match of src.matchAll(/import\s+(?:\{\s*(\w+)\s*\}|(\w+))\s+from\s+'([^']+)'/g)) {
    const className = match[1] || match[2];
    let spec = match[3];
    for(const [alias, target] of Object.entries(ALIAS_MAP)) {
      if(spec.startsWith(alias)) {
        spec = target + spec.slice(alias.length);
        break;
      }
    }
    classToPath.set(className, spec.endsWith('.js') ? spec : `${spec}.js`);
  }
  const managerToPath = new Map();
  for(const match of src.matchAll(/(\w+):\s*new\s+(\w+)/g)) {
    if(classToPath.has(match[2])) {
      managerToPath.set(match[1], classToPath.get(match[2]));
    }
  }
  managerToPath.set('appStateManager', 'src/lib/appManagers/appStateManager.js');
  managerToPath.set('appStoragesManager', 'src/lib/appManagers/appStoragesManager.js');
  return managerToPath;
}

function collectClassMembers(relPath, parser, visited = new Set()) {
  if(visited.has(relPath)) return new Set();
  visited.add(relPath);
  const abs = join(ROOT, relPath);
  let src;
  try {
    src = readFileSync(abs, 'utf8');
  } catch{
    return new Set();
  }
  const names = new Set();
  const ast = parser.parse(src, {
    sourceType: 'unambiguous',
    plugins: ['jsx', 'classProperties', 'objectRestSpread', 'optionalChaining', 'decorators-legacy']
  });
  const walk = (node) => {
    if(!node || typeof node !== 'object') return;
    if(
      (node.type === 'ClassMethod' || node.type === 'ClassProperty' || node.type === 'ObjectMethod' || node.type === 'ObjectProperty') &&
      node.key?.type === 'Identifier'
    ) {
      names.add(node.key.name);
    }
    if(node.type === 'AssignmentExpression' && node.left?.type === 'MemberExpression') {
      if(node.left.object?.type === 'ThisExpression' && node.left.property?.type === 'Identifier') {
        names.add(node.left.property.name);
      }
    }
    if(node.type === 'ImportDeclaration') {
      const spec = node.source.value;
      if(spec.startsWith('./') || spec.startsWith('@appManagers/') || spec.startsWith('@lib/storages/') || spec.startsWith('@lib/appManagers/')) {
        let target;
        if(spec.startsWith('./')) {
          target = join(relPath, '..', spec).replace(/\\/g, '/');
        } else {
          for(const [alias, replacement] of Object.entries(ALIAS_MAP)) {
            if(spec.startsWith(alias)) {
              target = replacement + spec.slice(alias.length);
              break;
            }
          }
        }
        if(target && !target.includes('/utils/')) {
          if(!target.endsWith('.js')) target += '.js';
          for(const member of collectClassMembers(target, parser, visited)) {
            names.add(member);
          }
        }
      }
    }
    for(const [key, value] of Object.entries(node)) {
      if(key === 'loc' || key === 'start' || key === 'end') continue;
      if(Array.isArray(value)) value.forEach(walk);
      else if(value && typeof value === 'object') walk(value);
    }
  };
  walk(ast);
  return names;
}

function createFakeModel(featureSet) {
  const model = {};
  for(const [feature, domains] of Object.entries(MODEL_FEATURES)) {
    if(featureSet && feature !== 'core' && !featureSet.has(feature)) continue;
    for(const [domain, names] of Object.entries(domains)) {
      model[domain] ||= {};
      for(const name of names) model[domain][name] = () => `${domain}.${name}`;
    }
  }
  return model;
}

function createFakeEvents() {
  return {
    on: () => () => {}
  };
}

function createFakeConstants() {
  return Object.fromEntries(BACKEND_PROVIDER_CONSTANT_KEYS.map((key) => [key, key]));
}

function createFakeCoreProvider(overrides = {}) {
  return {
    id: 'fake-provider',
    features: overrides.features || ['core'],
    constants: 'constants' in overrides ? overrides.constants : createFakeConstants(),
    events: 'events' in overrides ? overrides.events : createFakeEvents(),
    model: createFakeModel(new Set(overrides.features || ['core'])),
    createService(domain) {
      if(overrides.services && domain in overrides.services) {
        return overrides.services[domain];
      }
      const contract = BACKEND_CONTRACT[domain];
      const service = {};
      for(const method of contract.methodNames) {
        service[method] = () => `${domain}.${method}`;
      }
      return service;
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

  it('maps every contract method and peek on Telegram provider and verifies manager bindings', () => {
    const parser = loadParser(ROOT);
    const managerFiles = buildManagerFileMap();
    const memberCache = new Map();
    const missing = [];
    const provider = createTelegramProvider();
    const ctx = {accountNumber: 1, all: false, ack: false};

    for(const domain of BACKEND_DOMAINS) {
      const contract = BACKEND_CONTRACT[domain];
      const bindings = TELEGRAM_SERVICE_BINDINGS[domain];
      expect(bindings, `missing bindings for domain ${domain}`).toBeDefined();

      const service = provider.createService(domain, ctx);
      for(const contractMethod of contract.methodNames) {
        expect(typeof service[contractMethod], `missing method ${domain}.${contractMethod} on Telegram service`).toBe('function');
      }

      for(const [contractMethod, entry] of Object.entries(bindings)) {
        const [managerName, managerMethod] = entry;
        const filePath = managerFiles.get(managerName);
        expect(filePath, `unknown manager ${managerName}`).toBeDefined();

        if(!memberCache.has(managerName)) {
          memberCache.set(managerName, collectClassMembers(filePath, parser));
        }
        if(!memberCache.get(managerName).has(managerMethod)) {
          missing.push(`${domain}.${contractMethod} -> ${managerName}.${managerMethod} (${filePath})`);
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it('routes default, forAccount, acknowledged and all calls with identical worker payloads', async() => {
    const invokeSpy = vi.spyOn(MTProtoMessagePort.prototype, 'invoke').mockResolvedValue('ok');

    await backend.messages.get({peerId: 123, messageId: 456});
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'appMessagesManager',
      method: 'getMessageByPeer',
      args: [123, 456],
      accountNumber: 1
    }, false);

    await backend.acknowledged.messages.get({peerId: 123, messageId: 456});
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'appMessagesManager',
      method: 'getMessageByPeer',
      args: [123, 456],
      accountNumber: 1
    }, true);

    await backend.forAccount(3).peers.get(789);
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'appPeersManager',
      method: 'getPeer',
      args: [789],
      accountNumber: 3
    }, false);

    await backend.forAccount(2).acknowledged.peers.get(789);
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'appPeersManager',
      method: 'getPeer',
      args: [789],
      accountNumber: 2
    }, true);

    await backend.all.session.stop();
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'networkerFactory',
      method: 'stopAll',
      args: [],
      accountNumber: undefined
    }, false);
  });

  it('instantiates services lazily per domain and caches them per view', () => {
    const created = [];
    const base = createFakeCoreProvider({features: TELEGRAM_FEATURES});
    const spyProvider = {
      ...base,
      id: 'lazy-spy',
      createService(domain, ctx) {
        created.push(`${domain}:${ctx.accountNumber ?? (ctx.all ? 'all' : 'default')}:${ctx.ack}`);
        return base.createService(domain, ctx);
      }
    };

    registerProvider(spyProvider, {activate: true});
    created.length = 0; // ignore validation pass

    const first = backend.messages;
    const second = backend.messages;
    expect(first).toBe(second);
    expect(created).toEqual(['messages:default:false']);

    const acct2 = backend.forAccount(2).messages;
    expect(acct2).not.toBe(first);
    expect(created).toEqual(['messages:default:false', 'messages:2:false']);
  });

  it('fails loudly when a provider omits a required core or declared capability method', () => {
    const brokenCore = createFakeCoreProvider({
      services: {
        messages: {} // missing all messages methods
      }
    });
    expect(() => validateProvider(brokenCore)).toThrow(/domain "messages".*missing required method/i);

    const brokenStories = createFakeCoreProvider({
      features: ['core', 'stories'],
      services: {
        stories: {getAllStories: () => {}} // missing the rest
      }
    });
    expect(() => registerProvider(brokenStories)).toThrow(/domain "stories".*missing required method/i);
  });

  it('allows omitting domains for undeclared optional features and throws with method and feature name on call', () => {
    const minimal = createFakeCoreProvider({
      features: ['core']
    });
    registerProvider(minimal, {activate: true});
    setActiveProvider('fake-provider');

    expect(backend.supports('core')).toBe(true);
    expect(backend.supports('stories')).toBe(false);
    expect(backend.messages.sendText()).toBe('messages.sendText');
    expect(() => backend.stories.getAllStories()).toThrow(/does not support feature "stories".*stories\.getAllStories/i);
  });

  it('reads entities through the active provider model and requires one', () => {
    registerProvider(createTelegramProvider(), {activate: true});
    expect(backend.model.message.kind({_: 'messageService'})).toBe('service');
    registerProvider(createFakeCoreProvider(), {activate: true});
    expect(backend.model.message.kind({})).toBe('message.kind');
    expect(() => validateProvider({...createFakeCoreProvider(), model: undefined})).toThrow(/model/i);
  });

  it('fails validation when a provider omits a required peek method, events bus, or constants', () => {
    const fullPeersService = createFakeCoreProvider().createService('peers');
    delete fullPeersService.peek;
    const missingPeek = createFakeCoreProvider({
      services: {peers: fullPeersService}
    });
    expect(() => validateProvider(missingPeek)).toThrow(/domain "peers".*peek/i);

    expect(() => validateProvider(createFakeCoreProvider({events: undefined}))).toThrow(/events bus/i);
    expect(() => validateProvider(createFakeCoreProvider({features: ['core', 'payments'], constants: {}})))
      .toThrow(/constants is missing required key/i);
  });

  it('allows a core-only provider to register with only core model domains and no Telegram constants', () => {
    const coreOnlyFeatures = new Set(['core']);
    const coreOnlyProvider = {
      ...createFakeCoreProvider({
        features: ['core'],
        constants: {}
      }),
      id: 'memory-core-only',
      model: createFakeModel(coreOnlyFeatures)
    };
    expect(coreOnlyProvider.model.story).toBeUndefined();
    expect(coreOnlyProvider.model.payment).toBeUndefined();
    expect(coreOnlyProvider.model.call).toBeUndefined();
    expect(() => validateProvider(coreOnlyProvider)).not.toThrow();

    // Declaring a feature requires its model domain and provider constants
    const missingStoriesModel = {
      ...coreOnlyProvider,
      id: 'missing-stories-model',
      features: ['core', 'stories']
    };
    expect(() => validateProvider(missingStoriesModel)).toThrow(/story \(missing domain for feature "stories"\)/i);
  });

  it('throws on every peek when proxy or rootScope is unregistered, and preserves da7f214d9 semantics when registered', () => {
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
      expect(() => backend.messages.peekGroupsFirstMessage({mid: 1, grouped_id: 'missing-group'})).toThrow();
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

  it('retains fullPeers across snapshots, keeps entries beyond 250, and ignores background accounts', () => {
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

    apiManagerProxy.invalidateCachedFullPeerRpc(undefined, undefined);
  });

  it('requires explicit activation on registerProvider and never silently activates another provider on unregister', () => {
    resetProviders();
    expect(hasActiveProvider()).toBe(false);
    expect(() => getActiveProvider()).toThrow(/No active backend provider/i);

    const p1 = {...createFakeCoreProvider(), id: 'provider-one'};
    const p2 = {...createFakeCoreProvider(), id: 'provider-two'};
    registerProvider(p1);
    expect(hasActiveProvider()).toBe(false);

    registerProvider(p2, {activate: true});
    expect(getActiveProvider().id).toBe('provider-two');

    unregisterProvider('provider-two');
    expect(hasActiveProvider()).toBe(false);
    expect(() => getActiveProvider()).toThrow(/No active backend provider/i);
  });

  it('supports two registered providers at once via opaque accountRef with isolated data, features, and events', async() => {
    const alphaListeners = new Map();
    const betaListeners = new Map();
    const makeBus = (store) => ({
      on(name, listener) {
        let set = store.get(name);
        if(!set) {
          set = new Set();
          store.set(name, set);
        }
        set.add(listener);
        return () => set.delete(listener);
      }
    });
    const emitTo = (store, name, payload) => {
      for(const fn of store.get(name) || []) {
        fn(payload);
      }
    };

    const alpha = {
      ...createFakeCoreProvider({features: ['core', 'stories']}),
      id: 'alpha',
      createEvents: ({accountNumber}) => makeBus(alphaListeners.get(accountNumber) || (alphaListeners.set(accountNumber, new Map()), alphaListeners.get(accountNumber))),
      createService(domain, ctx) {
        const base = createFakeCoreProvider({features: ['core', 'stories']}).createService(domain, ctx);
        return {
          ...base,
          sendText: () => `alpha:${ctx.accountNumber}`
        };
      }
    };
    const beta = {
      ...createFakeCoreProvider({features: ['core']}),
      id: 'beta',
      createEvents: ({accountNumber}) => makeBus(betaListeners.get(accountNumber) || (betaListeners.set(accountNumber, new Map()), betaListeners.get(accountNumber))),
      createService(domain, ctx) {
        const base = createFakeCoreProvider({features: ['core']}).createService(domain, ctx);
        return {
          ...base,
          sendText: () => `beta:${ctx.accountNumber}`
        };
      }
    };

    registerProvider(alpha, {activate: true});
    registerProvider(beta);

    const refAlpha1 = createAccountRef({providerId: 'alpha', accountId: 1});
    const refBeta2 = createAccountRef({providerId: 'beta', accountId: 2});
    expect(isAccountRef(refAlpha1)).toBe(true);
    expect(isAccountRef({providerId: 'alpha', accountId: 1})).toBe(false);
    expect(() => backend.for({providerId: 'alpha', accountId: 1})).toThrow(/Invalid accountRef/i);

    const viewAlpha = backend.for(refAlpha1);
    const viewBeta = backend.for(refBeta2);
    expect(backend.for(refAlpha1)).toBe(viewAlpha); // cached plain view, no per-call allocation
    expect(viewAlpha.messages.sendText()).toBe('alpha:1');
    expect(viewBeta.messages.sendText()).toBe('beta:2');
    expect(viewAlpha.supports('stories')).toBe(true);
    expect(viewBeta.supports('stories')).toBe(false);
    expect(() => viewBeta.stories.getAllStories()).toThrow(/does not support feature "stories".*stories\.getAllStories/i);

    const alphaSeen = [];
    const betaSeen = [];
    const offAlpha = viewAlpha.events.on(BACKEND_EVENTS.MESSAGE_SENT, (p) => alphaSeen.push(p));
    const offBeta = viewBeta.events.on(BACKEND_EVENTS.MESSAGE_SENT, (p) => betaSeen.push(p));
    emitTo(alphaListeners.get(1), BACKEND_EVENTS.MESSAGE_SENT, 'a1');
    emitTo(betaListeners.get(2), BACKEND_EVENTS.MESSAGE_SENT, 'b2');
    expect(alphaSeen).toEqual(['a1']);
    expect(betaSeen).toEqual(['b2']);
    offAlpha();
    offBeta();

    // Telegram account numbers route through the same backend.for(ref) path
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
    }, {accountNumber: 1, all: false, ack: false});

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
