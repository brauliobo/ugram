import {describe, expect, it, vi} from 'vitest';
import {AppNotificationsManager} from '@appManagers/appNotificationsManager';

describe('AppNotificationsManager notification lifecycle APIs', () => {
  it('loads exception updates with server compare flags and processes them', async() => {
    const invokeApi = vi.fn().mockResolvedValue({_: 'updates'});
    const processUpdateMessage = vi.fn();
    const getInputPeerById = vi.fn().mockReturnValue({_: 'inputPeerUser', user_id: 7, access_hash: 8});
    const manager = new AppNotificationsManager();
    Object.assign(manager, {
      apiManager: {invokeApi},
      apiUpdatesManager: {processUpdateMessage},
      appPeersManager: {getInputPeerById}
    });

    await manager.getNotifyExceptions({compareSound: true, compareStories: true, peerId: 7});

    expect(invokeApi).toHaveBeenCalledWith('account.getNotifyExceptions', {
      compare_sound: true,
      compare_stories: true,
      peer: {
        _: 'inputNotifyPeer',
        peer: {_: 'inputPeerUser', user_id: 7, access_hash: 8}
      }
    });
    expect(processUpdateMessage).toHaveBeenCalledWith({_: 'updates'});
  });

  it('resets local notification caches only after the server reset call', async() => {
    const invokeApi = vi.fn().mockResolvedValue(true);
    const dispatchEvent = vi.fn();
    const manager = new AppNotificationsManager();
    Object.assign(manager, {
      apiManager: {invokeApi},
      rootScope: {dispatchEvent}
    });
    manager.peerSettings.notifyPeer[7] = {mute_until: 10};
    manager.getNotifyPeerTypePromise = Promise.resolve([]);
    manager.notifyContactsSignUp = Promise.resolve(true);
    manager.reactionsNotifySettings = Promise.resolve({});

    await manager.resetNotifySettings();

    expect(invokeApi).toHaveBeenCalledWith('account.resetNotifySettings');
    expect(manager.peerSettings.notifyPeer).toEqual({});
    expect(manager.getNotifyPeerTypePromise).toBeUndefined();
    expect(manager.notifyContactsSignUp).toBeUndefined();
    expect(manager.reactionsNotifySettings).toBeUndefined();
    expect(dispatchEvent).toHaveBeenCalledWith('notify_settings_reset');
  });

  it('keeps notification caches when the server rejects the reset', async() => {
    const invokeApi = vi.fn().mockResolvedValue({_: 'boolFalse'});
    const dispatchEvent = vi.fn();
    const manager = new AppNotificationsManager();
    Object.assign(manager, {
      apiManager: {invokeApi},
      rootScope: {dispatchEvent}
    });
    const peerSettings = manager.peerSettings;
    peerSettings.notifyPeer[7] = {mute_until: 10};
    manager.getNotifyPeerTypePromise = Promise.resolve([]);

    await manager.resetNotifySettings();

    expect(manager.peerSettings).toBe(peerSettings);
    expect(manager.peerSettings.notifyPeer[7]).toEqual({mute_until: 10});
    expect(manager.getNotifyPeerTypePromise).not.toBeUndefined();
    expect(dispatchEvent).not.toHaveBeenCalled();
  });
});
