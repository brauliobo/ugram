import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  vi.stubGlobal('Worker', class Worker {
    addEventListener() {}
    terminate() {}
  });
});

vi.mock('@components/popups/vuePopupLifecycle', () => ({createVuePopup: vi.fn()}));

import {createNewAuthorizationController, formatAuthorizationOrigin} from './newAuthorizationController';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createSource(initial) {
  let snapshot = initial;
  const listeners = new Set();
  return {
    getSnapshot: () => snapshot,
    set(next) {
      snapshot = next;
      listeners.forEach((listener) => listener(snapshot));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

const authorization = {device: 'Safari on iPhone', hash: 42, location: 'Dubai, UAE'};

afterEach(() => {
  vi.useRealTimers();
});

describe('new authorization controller', () => {
  it('projects the first authorization and follows sidebar collapse changes', () => {
    const authorizationsSource = createSource([authorization]);
    const foldersSidebarSource = createSource({isSidebarCollapsed: false});
    const controller = createNewAuthorizationController({authorizationsSource, foldersSidebarSource});

    expect(formatAuthorizationOrigin(authorization)).toBe('Safari on iPhone, Dubai, UAE');
    expect(controller.getSnapshot()).toMatchObject({
      authorization,
      collapsed: false,
      total: 1
    });
    foldersSidebarSource.set({isSidebarCollapsed: true});
    expect(controller.getSnapshot().collapsed).toBe(true);
    authorizationsSource.set([]);
    expect(controller.getSnapshot().authorization).toBeUndefined();
    controller.dispose();
  });

  it('confirms and denies through the account manager with lifecycle-safe callbacks', async() => {
    vi.useFakeTimers();
    const authorizationsSource = createSource([authorization]);
    const confirmed = vi.fn();
    const prevented = vi.fn();
    const onError = vi.fn();
    const managers = ((__m) => { mockBackend({account: {...__m.appAccountManager}}); return __m; })({
      appAccountManager: {
        confirmUnconfirmedAuthorization: vi.fn(async() => true),
        resetAuthorization: vi.fn(async() => true)
      }
    });
    const controller = createNewAuthorizationController({
      actions: {
        onError,
        showAuthorizationConfirmed: confirmed,
        showAuthorizationPrevented: prevented
      },
      authorizationsSource,
      foldersSidebarSource: createSource({isSidebarCollapsed: false}),
      managers
    });

    expect(await controller.perform('confirm')).toBe(true);
    expect(managers.appAccountManager.confirmUnconfirmedAuthorization).toHaveBeenCalledWith(42);
    expect(confirmed).toHaveBeenCalledOnce();

    expect(await controller.perform('deny')).toBe(true);
    expect(managers.appAccountManager.resetAuthorization).toHaveBeenCalledWith(42);
    vi.runOnlyPendingTimers();
    expect(prevented).toHaveBeenCalledWith(authorization);
    expect(onError).not.toHaveBeenCalled();
    controller.dispose();
  });

  it('reports manager failures without leaving the processing state active', async() => {
    const error = {type: 'FRESH_RESET_AUTHORISATION_FORBIDDEN'};
    const onError = vi.fn();
    const controller = createNewAuthorizationController({
      actions: {onError},
      authorizationsSource: createSource([authorization]),
      foldersSidebarSource: createSource({isSidebarCollapsed: false}),
      managers: ((__m) => { mockBackend({account: {...__m.appAccountManager}}); return __m; })({
        appAccountManager: {
          confirmUnconfirmedAuthorization: vi.fn(async() => {
            throw error;
          })
        }
      })
    });

    expect(await controller.perform('confirm')).toBe(false);
    expect(onError).toHaveBeenCalledWith(error);
    expect(controller.getSnapshot().processing).toBe(false);
    controller.dispose();
  });
});
