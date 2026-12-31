import {beforeEach, describe, expect, it, vi} from 'vitest';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const mocks = vi.hoisted(() => {
  const listeners = new Map();
  const getPremium = vi.fn();
  const backend = {
    session: {
      getPremium
    }
  };
  const rootScope = {
    myId: 0,
    premium: false,
    managers: {
      rootScope: {
        getPremium
      }
    },
    addEventListener: vi.fn((name, listener) => {
      const eventListeners = listeners.get(name) || [];
      eventListeners.push(listener);
      listeners.set(name, eventListeners);
    }),
    dispatch(name, value) {
      if(name === 'premium_toggle') {
        rootScope.premium = value;
      }

      (listeners.get(name) || []).forEach((listener) => listener(value));
    }
  };

  return {backend, listeners, rootScope};
});

vi.mock('@backend', () => ({default: mocks.backend}));
vi.mock('@lib/rootScope', () => ({default: mocks.rootScope}));

describe('premium store', () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.listeners.clear();
    mocks.rootScope.myId = 0;
    mocks.rootScope.premium = false;
    mocks.rootScope.managers.rootScope.getPremium.mockReset();
    mocks.rootScope.addEventListener.mockClear();
  });

  it('starts from rootScope and preserves the shared accessor', async() => {
    mocks.rootScope.premium = true;
    const {default: usePremium} = await import('@stores/premium');

    const first = usePremium();
    const second = usePremium();
    expect(first).toBe(second);
    expect(first()).toBe(true);
    expect(first.getSnapshot()).toBe(true);
    expect(mocks.rootScope.managers.rootScope.getPremium).not.toHaveBeenCalled();
  });

  it('publishes ordered premium toggles after rootScope updates and dedupes values', async() => {
    const {default: usePremium} = await import('@stores/premium');
    const premium = usePremium();
    const first = vi.fn(() => expect(mocks.rootScope.premium).toBe(premium()));
    const second = vi.fn();
    premium.subscribe(first);
    premium.subscribe(second);

    mocks.rootScope.dispatch('premium_toggle', true);
    mocks.rootScope.dispatch('premium_toggle', true);

    expect(premium()).toBe(true);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    expect(first.mock.invocationCallOrder[0]).toBeLessThan(second.mock.invocationCallOrder[0]);
  });

  it('unsubscribes safely without affecting other listeners', async() => {
    const {default: usePremium} = await import('@stores/premium');
    const premium = usePremium();
    const removed = vi.fn();
    const active = vi.fn();
    const unsubscribe = premium.subscribe(removed);
    premium.subscribe(active);

    unsubscribe();
    unsubscribe();
    mocks.rootScope.dispatch('premium_toggle', true);

    expect(removed).not.toHaveBeenCalled();
    expect(active).toHaveBeenCalledOnce();
  });

  it('refreshes asynchronously after authentication without blocking import', async() => {
    let resolvePremium;
    mocks.rootScope.myId = 1;
    mocks.rootScope.managers.rootScope.getPremium.mockReturnValue(new Promise((resolve) => {
      resolvePremium = resolve;
    }));

    const importPromise = import('@stores/premium');
    const {default: usePremium} = await importPromise;
    expect(usePremium()()).toBe(false);
    expect(mocks.rootScope.managers.rootScope.getPremium).toHaveBeenCalledOnce();

    resolvePremium(true);
    await Promise.resolve();
    expect(usePremium()()).toBe(true);
  });

  it('contains no Solid source dependency', async() => {
    const source = await readFile(resolve(process.cwd(), 'src/stores/premium.js'), 'utf8');

    expect(source).not.toMatch(/from 'solid-js'/);
    expect(source).not.toMatch(/from 'solid-js\/store'/);
  });
});
