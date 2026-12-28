import {describe, expect, it, vi} from 'vitest';
import AppStateManager from '@appManagers/appStateManager';
import {AppNotificationsManager} from '@appManagers/appNotificationsManager';
import ThumbsStorage from '@lib/storages/thumbs';
import {AppMessagesManager} from '@appManagers/appMessagesManager';

describe('worker {key} destructuring regression coverage', () => {
  it('guards AppStateManager.getSomethingCached against undefined options and missing key', () => {
    const stateManager = Object.create(AppStateManager.prototype);
    stateManager.state = {existing: {timestamp: Date.now(), value: 42}};
    stateManager.pushToState = vi.fn();

    expect(() => stateManager.getSomethingCached(undefined)).not.toThrow();
    expect(stateManager.getSomethingCached(undefined)).toBeUndefined();
    expect(stateManager.getSomethingCached({defaultValue: 'fallback'})).toBe('fallback');
    expect(stateManager.pushToState).not.toHaveBeenCalled();

    expect(stateManager.getSomethingCached({
      defaultValue: 0,
      getValue: () => Promise.resolve(99),
      key: 'existing'
    })).toBe(42);
  });

  it('guards AppNotificationsManager.savePeerSettings against undefined options and missing identifiers', () => {
    const dispatchEvent = vi.fn();
    const getState = vi.fn(() => Promise.resolve({notifySettings: {}}));
    const pushToState = vi.fn();
    const checkMuteUntilThrottled = vi.fn();
    const manager = Object.create(AppNotificationsManager.prototype);
    manager.peerSettings = {
      notifyCommunity: {},
      notifyForumTopic: {},
      notifyPeer: {}
    };
    manager.rootScope = {dispatchEvent};
    manager.appStateManager = {getState, pushToState};
    manager.checkMuteUntilThrottled = checkMuteUntilThrottled;

    expect(() => manager.savePeerSettings(undefined)).not.toThrow();
    expect(() => manager.savePeerSettings({})).not.toThrow();
    expect(dispatchEvent).not.toHaveBeenCalled();
    expect(getState).not.toHaveBeenCalled();
    expect(checkMuteUntilThrottled).not.toHaveBeenCalled();
    expect(Object.prototype.hasOwnProperty.call(manager.peerSettings, 'undefined')).toBe(false);

    const settings = {_: 'peerNotifySettings', silent: true};
    manager.savePeerSettings({peerId: 777000, settings});
    expect(manager.peerSettings.notifyPeer['777000']).toBe(settings);
    expect(checkMuteUntilThrottled).toHaveBeenCalledOnce();
  });

  it('guards ThumbsStorage objectURLCache getOwner/onEvict callbacks against undefined key objects', () => {
    const storage = new ThumbsStorage();
    storage.getAccountNumber = () => 1;
    storage.invalidateCacheContext = vi.fn();

    expect(() => storage.objectURLCache.options.getOwner(undefined)).not.toThrow();
    expect(() => storage.objectURLCache.options.onEvict(undefined, 'blob:test')).not.toThrow();
    expect(storage.invalidateCacheContext).toHaveBeenCalledWith(undefined, undefined, 'blob:test');
  });

  it('guards AppMessagesManager notify_peer_type_settings listener against undefined payload', () => {
    let listener;
    const dispatchEvent = vi.fn();
    const getFolderDialogs = vi.fn(() => []);
    const manager = Object.create(AppMessagesManager.prototype);
    manager.rootScope = {
      addEventListener: (event, cb) => {
        if(event === 'notify_peer_type_settings') {
          listener = cb;
        }
      },
      dispatchEvent
    };
    manager.dialogsStorage = {getFolderDialogs};
    manager.appPeersManager = {
      isAnyGroup: () => false,
      isBroadcast: () => false
    };
    manager.clear = vi.fn();
    manager.apiUpdatesManager = {addMultipleEventsListeners: vi.fn()};
    manager.pruneEphemeralMessages = vi.fn();

    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval').mockReturnValue(0);
    try {
      manager.after();
    } catch {
      // Stop after notify_peer_type_settings listener has been registered
    } finally {
      setIntervalSpy.mockRestore();
    }

    expect(typeof listener).toBe('function');
    expect(() => listener(undefined)).not.toThrow();
    expect(() => listener({})).not.toThrow();
    expect(getFolderDialogs).not.toHaveBeenCalled();

    listener({key: 'notifyUsers', settings: {_: 'peerNotifySettings'}});
    expect(getFolderDialogs).toHaveBeenCalledTimes(2);
  });
});
