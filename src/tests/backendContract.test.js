import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';
import backend, {
  BACKEND_CONTRACT,
  BACKEND_DOMAINS,
  BACKEND_EVENTS,
  registerProvider,
  resetProviders,
  setActiveProvider,
  validateProvider
} from '@backend';
import {BACKEND_PROVIDER_CONSTANT_KEYS, NULL_PEER_ID} from '@backend/constants';
import {MODEL_CONTRACT} from '@backend/model';
import {createTelegramProvider, TELEGRAM_CAPABILITIES, TELEGRAM_SERVICE_BINDINGS} from '@/backends/telegram/index';
import {getTelegramProxy, setTelegramProxy} from '@/backends/telegram/transport';
import {uiEvents, UI_EVENTS} from '@/ui/uiEvents';
import ListenerSetter from '@helpers/listenerSetter';
import apiManagerProxy from '@lib/apiManagerProxy';
import {FULL_PEERS_MIRROR_MAX_ENTRIES} from '@lib/apiManagerProxy/cacheAndBatching';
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

function createFakeModel() {
  return Object.fromEntries(Object.entries(MODEL_CONTRACT).map(([domain, names]) => {
    return [domain, Object.fromEntries(names.map((name) => [name, () => `${domain}.${name}`]))];
  }));
}

function createFakeEvents() {
  return {
    addEventListener: () => {},
    on: () => () => {},
    removeEventListener: () => {}
  };
}

function createFakeConstants() {
  return Object.fromEntries(BACKEND_PROVIDER_CONSTANT_KEYS.map((key) => [key, key]));
}

function createFakeCoreProvider(overrides = {}) {
  return {
    id: 'fake-provider',
    capabilities: {core: true, ...overrides.capabilities},
    constants: 'constants' in overrides ? overrides.constants : createFakeConstants(),
    events: 'events' in overrides ? overrides.events : createFakeEvents(),
    model: createFakeModel(),
    createService(domain) {
      if(overrides.services && domain in overrides.services) {
        return overrides.services[domain];
      }
      const contract = BACKEND_CONTRACT[domain];
      const service = {};
      for(const method of contract.methods) {
        service[method] = () => `${domain}.${method}`;
      }
      if(contract.peeks) {
        for(const peek of contract.peeks) {
          service[peek] = () => `${domain}.${peek}`;
        }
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
      for(const contractMethod of [...contract.methods, ...(contract.peeks || [])]) {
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
    const invokeSpy = vi.spyOn(apiManagerProxy, 'invoke').mockResolvedValue('ok');

    await backend.messages.getMessageByPeer(123, 456);
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'appMessagesManager',
      method: 'getMessageByPeer',
      args: [123, 456],
      accountNumber: 1
    }, false);

    await backend.acknowledged.messages.getMessageByPeer(123, 456);
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'appMessagesManager',
      method: 'getMessageByPeer',
      args: [123, 456],
      accountNumber: 1
    }, true);

    await backend.forAccount(3).peers.getPeer(789);
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'appPeersManager',
      method: 'getPeer',
      args: [789],
      accountNumber: 3
    }, false);

    await backend.forAccount(2).acknowledged.peers.getPeer(789);
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'appPeersManager',
      method: 'getPeer',
      args: [789],
      accountNumber: 2
    }, true);

    await backend.all.session.stopAll();
    expect(invokeSpy).toHaveBeenLastCalledWith('manager', {
      name: 'networkerFactory',
      method: 'stopAll',
      args: [],
      accountNumber: undefined
    }, false);
  });

  it('instantiates services lazily per domain and caches them per view', () => {
    const created = [];
    const base = createFakeCoreProvider({capabilities: TELEGRAM_CAPABILITIES});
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
      capabilities: {stories: true},
      services: {
        stories: {getAllStories: () => {}} // missing the rest
      }
    });
    expect(() => registerProvider(brokenStories)).toThrow(/domain "stories".*capability "stories".*missing required method/i);
  });

  it('allows omitting domains for undeclared optional capabilities and rejects access to them', () => {
    const minimal = createFakeCoreProvider({
      capabilities: {stories: false}
    });
    registerProvider(minimal, {activate: true});
    setActiveProvider('fake-provider');

    expect(backend.hasCapability('core')).toBe(true);
    expect(backend.hasCapability('stories')).toBe(false);
    expect(backend.messages.sendText()).toBe('messages.sendText');
    expect(() => backend.stories).toThrow(/does not support capability "stories"/i);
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
    delete fullPeersService.peekPeer;
    const missingPeek = createFakeCoreProvider({
      services: {peers: fullPeersService}
    });
    expect(() => validateProvider(missingPeek)).toThrow(/domain "peers".*peekPeer/i);

    expect(() => validateProvider(createFakeCoreProvider({events: undefined}))).toThrow(/events bus/i);
    expect(() => validateProvider(createFakeCoreProvider({constants: {}}))).toThrow(/constants is missing required key/i);
  });

  it('returns safe synchronous defaults for peeks before the first mirror arrives and when proxy is unregistered', () => {
    const prevProxy = getTelegramProxy();
    try {
      setTelegramProxy(null);
      expect(backend.peers.peekPeer(123)).toBeUndefined();
      expect(backend.peers.peekIsChannel(123)).toBe(false);
      expect(backend.users.peekUser(123)).toBeUndefined();
      expect(backend.chats.peekChat(123)).toBeUndefined();
      expect(backend.dialogs.peekDialog(123)).toBeUndefined();
      expect(backend.dialogs.peekForumTopic(123, 1)).toBeUndefined();
      expect(backend.profile.peekFullPeer(123)).toBeUndefined();
      expect(backend.messages.peekMessageByPeer(123, 1)).toBeUndefined();
      expect(backend.messages.peekGroupsFirstMessage({mid: 1, grouped_id: 'g1'})).toBeUndefined();
      expect(backend.messages.peekMessagesByGroupedId('g1')).toEqual([]);
      expect(backend.messages.peekMidsByGroupedId('g1')).toEqual([]);
      expect(backend.session.peekAllTabStates()).toEqual([]);
      expect(backend.session.peekOpenTabsCount()).toBe(0);
      expect(backend.session.peekHasTabOpenFor(1)).toBe(false);
      expect(backend.files.peekCacheContext({}, '')).toEqual({downloaded: 0, url: '', type: ''});
      expect(backend.files.peekIsServiceWorkerOnline()).toBe(false);
      expect(backend.session.peekMyId()).toBe(NULL_PEER_ID);

      setTelegramProxy(prevProxy);
      expect(backend.peers.peekPeer(999999999)).toBeUndefined();
      expect(backend.messages.peekGroupsFirstMessage({mid: 1, grouped_id: 'missing-group'})).toBeUndefined();
      expect(backend.messages.peekMessagesByGroupedId('missing-group')).toEqual([]);
      expect(backend.session.peekAllTabStates()).toEqual([]);
      expect(backend.session.peekOpenTabsCount()).toBe(0);
    } finally {
      setTelegramProxy(prevProxy);
    }
  });

  it('dispatches backend events synchronously in order, supports unsubscribe and ListenerSetter, and filters per account', () => {
    const order = [];
    const unsub1 = backend.events.on(BACKEND_EVENTS.PEER_FULL_UPDATE, (peerId) => order.push(`on1:${peerId}`));
    const ls = new ListenerSetter();
    ls.add(backend.events)(BACKEND_EVENTS.PEER_FULL_UPDATE, (peerId) => order.push(`ls:${peerId}`));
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
    unsub2();
  });

  it('supports uiEvents bus with on/emit/unsubscribe and ListenerSetter', () => {
    const seen = [];
    const unsub = uiEvents.on(UI_EVENTS.THEME_CHANGED, (arg) => seen.push(`on:${arg}`));
    const ls = new ListenerSetter();
    ls.add(uiEvents)(UI_EVENTS.THEME_CHANGED, (arg) => seen.push(`ls:${arg}`));

    uiEvents.emit(UI_EVENTS.THEME_CHANGED, 'dark');
    expect(seen).toEqual(['on:dark', 'ls:dark']);

    unsub();
    ls.removeAll();
    seen.length = 0;
    uiEvents.emit(UI_EVENTS.THEME_CHANGED, 'light');
    expect(seen).toEqual([]);
  });

  it('bounds the fullPeers mirror with an LRU cap matching da7f214d9', () => {
    apiManagerProxy.invalidateCachedFullPeerRpc(undefined, undefined);
    for(let i = 1; i <= FULL_PEERS_MIRROR_MAX_ENTRIES + 5; ++i) {
      apiManagerProxy.setMirroredFullPeer(i, {id: i});
    }
    expect(Object.keys(apiManagerProxy.mirrors.fullPeers).length).toBe(FULL_PEERS_MIRROR_MAX_ENTRIES);
    expect(backend.profile.peekFullPeer(1)).toBeUndefined();
    expect(backend.profile.peekFullPeer(FULL_PEERS_MIRROR_MAX_ENTRIES + 5)).toEqual({id: FULL_PEERS_MIRROR_MAX_ENTRIES + 5});
    apiManagerProxy.invalidateCachedFullPeerRpc(undefined, undefined);
  });
});
