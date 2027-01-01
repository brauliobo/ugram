import {describe, expect, it, vi} from 'vitest';
import {AppCallsManager} from '@appManagers/appCallsManager';

function callMessage(id) {
  return {
    _: 'messageService',
    id,
    action: {_: 'messageActionPhoneCall', call_id: id, pFlags: {}},
    date: 1700000000,
    peer_id: {_: 'peerUser', user_id: 42},
    pFlags: {}
  };
}

function createManager(result) {
  return {
    apiManager: {invokeApiSingle: vi.fn().mockResolvedValue(result)},
    appPeersManager: {saveApiPeers: vi.fn()}
  };
}

describe('AppCallsManager call history', () => {
  it('keeps a short messages slice pageable and advances from the raw cursor', async() => {
    const message = callMessage(90);
    const empty = {_: 'messageEmpty', id: 80, peer_id: message.peer_id};
    const result = {_: 'messages.messagesSlice', chats: [], count: 3, messages: [message, empty], users: []};
    const manager = createManager(result);

    await expect(AppCallsManager.prototype.getCallHistory.call(manager, 100, 20)).resolves.toEqual({
      messages: [message],
      isEnd: false,
      nextOffsetId: 80
    });
    expect(manager.apiManager.invokeApiSingle).toHaveBeenCalledWith('messages.search', expect.objectContaining({offset_id: 100, limit: 20}), {noErrorBox: true});
    expect(manager.appPeersManager.saveApiPeers).toHaveBeenCalledWith(result);
  });
});
