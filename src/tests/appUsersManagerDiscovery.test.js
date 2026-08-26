import {describe, expect, it, vi} from 'vitest';
import {AppUsersManager} from '@appManagers/appUsersManager';

function createManager(invokeApi = vi.fn().mockResolvedValue({_: 'boolTrue'})) {
  const manager = new AppUsersManager();
  const dispatchEvent = vi.fn();
  const getInputPeerById = vi.fn().mockReturnValue({_: 'inputPeerUser', user_id: 7, access_hash: 8});
  Object.assign(manager, {
    apiManager: {invokeApi},
    appPeersManager: {getInputPeerById},
    appStateManager: {
      getState: vi.fn().mockResolvedValue({topPeersCache: {correspondents: {peers: [{id: 7}]}}}),
      pushToState: vi.fn().mockResolvedValue(undefined)
    },
    rootScope: {dispatchEvent},
    getTopPeersPromises: {}
  });
  return {dispatchEvent, getInputPeerById, manager};
}

describe('AppUsersManager contacts discovery APIs', () => {
  it('edits the complete close-friends membership vector', async() => {
    const invokeApi = vi.fn().mockResolvedValue({_: 'boolTrue'});
    const {dispatchEvent, manager} = createManager(invokeApi);

    await manager.editCloseFriends([7, {id: 9}]);

    expect(invokeApi).toHaveBeenCalledWith('contacts.editCloseFriends', {id: [7, 9]});
    expect(dispatchEvent).toHaveBeenCalledWith('close_friends_update', [7, 9]);
  });

  it('resets one top-peer rating using the typed category and input peer', async() => {
    const invokeApi = vi.fn().mockResolvedValue({_: 'boolTrue'});
    const {dispatchEvent, getInputPeerById, manager} = createManager(invokeApi);

    await manager.resetTopPeerRating('correspondents', 7);

    expect(invokeApi).toHaveBeenCalledWith('contacts.resetTopPeerRating', {
      category: {_: 'topPeerCategoryCorrespondents'},
      peer: {_: 'inputPeerUser', user_id: 7, access_hash: 8}
    });
    expect(getInputPeerById).toHaveBeenCalledWith(7);
    expect(dispatchEvent).toHaveBeenCalledWith('top_peers_update', {
      category: 'correspondents',
      peerId: 7
    });
  });

  it('toggles top peers and clears stale local suggestions', async() => {
    const invokeApi = vi.fn().mockResolvedValue({_: 'boolTrue'});
    const {dispatchEvent, manager} = createManager(invokeApi);

    await manager.toggleTopPeers(false);

    expect(invokeApi).toHaveBeenCalledWith('contacts.toggleTopPeers', {enabled: false});
    expect(manager.appStateManager.pushToState).toHaveBeenCalledWith('topPeersCache', {});
    expect(dispatchEvent).toHaveBeenCalledWith('top_peers_toggle', false);
  });

  it('does not invalidate discovery state after a server false response', async() => {
    const invokeApi = vi.fn().mockResolvedValue({_: 'boolFalse'});
    const {dispatchEvent, manager} = createManager(invokeApi);
    manager.getTopPeersPromises.correspondents = Promise.resolve([]);

    await manager.toggleTopPeers(false);

    expect(manager.getTopPeersPromises.correspondents).toBeDefined();
    expect(dispatchEvent).not.toHaveBeenCalled();
  });
});
