import {describe, expect, it, vi} from 'vitest';
import {AppReactionsManager} from '@appManagers/appReactionsManager';

function createManager(storedMessage, {invokeApi} = {}) {
  const manager = new AppReactionsManager();
  const events = [];
  manager.rootScope = {
    myId: 1001,
    dispatchEvent: vi.fn((name, payload) => {
      events.push({name, payload});
    })
  };
  manager.appMessagesManager = {
    isEphemeralMessage: vi.fn(() => false),
    getMessageByPeer: vi.fn(() => storedMessage),
    generateFromId: vi.fn(() => ({_: 'peerUser', user_id: 1001}))
  };
  manager.appPeersManager = {
    isBroadcast: vi.fn(() => false),
    isMegagroup: vi.fn(() => false),
    getOutputPeer: vi.fn((peerId) => ({_: 'peerUser', user_id: peerId})),
    getPeerId: vi.fn((peer) => peer?.user_id || 1001),
    getInputPeerById: vi.fn((peerId) => ({_: 'inputPeerChannel', channel_id: Math.abs(peerId), access_hash: 'h'}))
  };
  manager.appStateManager = {
    getState: vi.fn(async() => ({}))
  };
  manager.apiUpdatesManager = {
    processLocalUpdate: vi.fn(),
    processUpdateMessage: vi.fn()
  };
  manager.apiManager = {
    getAppConfig: vi.fn(async() => ({reactions_user_max_default: 3})),
    invokeApi: vi.fn(invokeApi || (async() => ({_: 'updates', updates: []})))
  };
  manager.getPaidReactionPrivacy = vi.fn(async() => ({_: 'paidReactionPrivacyDefault'}));
  return {manager, events};
}

describe('AppReactionsManager local paid-reaction commands', () => {
  it('applyLocalReactions updates stored message, emits messages_reactions, and revertLocalReactions restores original state on undo', async() => {
    const originalReactions = {
      _: 'messageReactions',
      pFlags: {can_see_list: true},
      results: [{_: 'reactionCount', reaction: {_: 'reactionEmoji', emoticon: '👍'}, count: 1}]
    };
    const storedMessage = {
      _: 'message',
      id: 42,
      mid: 42,
      peerId: -100,
      peer_id: {_: 'peerChannel', channel_id: 100},
      reactions: originalReactions
    };
    const {manager, events} = createManager(storedMessage);

    const optimistic = await manager.applyLocalReactions({
      message: storedMessage,
      reaction: {_: 'reactionPaid'}
    });

    expect(storedMessage.reactions).toBe(optimistic);
    expect(optimistic.results[0].reaction).toEqual({_: 'reactionPaid'});
    expect(events).toHaveLength(1);
    expect(events[0].name).toBe('messages_reactions');
    expect(events[0].payload[0].message).toBe(storedMessage);
    expect(events[0].payload[0].changedResults).toEqual([optimistic.results[0]]);

    // Undo restores the exact original reactions object and emits messages_reactions
    manager.revertLocalReactions(-100, 42);
    expect(storedMessage.reactions).toBe(originalReactions);
    expect(events).toHaveLength(2);
    expect(events[1].payload[0]).toEqual({
      message: storedMessage,
      changedResults: [],
      removedResults: []
    });
  });

  it('rolls back stored message reactions when messages.sendPaidReaction rejects after keepBackup', async() => {
    const storedMessage = {
      _: 'message',
      id: 55,
      mid: 55,
      peerId: -200,
      peer_id: {_: 'peerChannel', channel_id: 200},
      reactions: undefined
    };
    const {manager, events} = createManager(storedMessage, {
      invokeApi: async() => {
        throw new Error('BALANCE_TOO_LOW');
      }
    });

    await manager.applyLocalReactions({
      message: storedMessage,
      reaction: {_: 'reactionPaid'}
    });
    expect(storedMessage.reactions).toBeDefined();

    // Timer fires: keepCurrent + keepBackup while RPC is in flight
    manager.revertLocalReactions(-200, 55, {keepCurrent: true, keepBackup: true});
    expect(storedMessage.reactions).toBeDefined();

    // RPC fails: manager automatically rolls back storedMessage.reactions to undefined and re-emits
    await expect(manager.sendReaction({
      message: storedMessage,
      reaction: {_: 'reactionPaid'},
      count: 3
    })).rejects.toThrow('BALANCE_TOO_LOW');

    expect(storedMessage.reactions).toBeUndefined();
    expect(events.at(-1).payload[0]).toEqual({
      message: storedMessage,
      changedResults: [],
      removedResults: []
    });
  });
});
