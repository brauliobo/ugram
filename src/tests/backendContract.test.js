import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';
import backend, {
  BACKEND_CONTRACT,
  BACKEND_DOMAINS,
  registerProvider,
  resetProviders,
  setActiveProvider,
  validateProvider
} from '@backend';
import {MODEL_CONTRACT} from '@backend/model';
import {createTelegramProvider, TELEGRAM_CAPABILITIES, TELEGRAM_SERVICE_BINDINGS} from '@/backends/telegram/index';
import apiManagerProxy from '@lib/apiManagerProxy';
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

function createFakeCoreProvider(overrides = {}) {
  return {
    id: 'fake-provider',
    capabilities: {core: true, ...overrides.capabilities},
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

  it('maps every contract method to a real method on the corresponding Telegram manager class', () => {
    const parser = loadParser(ROOT);
    const managerFiles = buildManagerFileMap();
    const memberCache = new Map();
    const missing = [];

    for(const domain of BACKEND_DOMAINS) {
      const contract = BACKEND_CONTRACT[domain];
      const bindings = TELEGRAM_SERVICE_BINDINGS[domain];
      expect(bindings, `missing bindings for domain ${domain}`).toBeDefined();

      for(const contractMethod of contract.methods) {
        const entry = bindings[contractMethod];
        expect(entry, `missing binding for ${domain}.${contractMethod}`).toBeDefined();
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
});
