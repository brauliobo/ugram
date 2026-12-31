import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import idleController from '@helpers/idleController';
import {getMiddleware} from '@helpers/middleware';
import apiManagerProxy from '@lib/apiManagerProxy';
import {AppMessagesManager} from '@appManagers/appMessagesManager';
import {BubblesPeerSetupMixin} from '@components/chat/bubbles/peerSetup';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('reaction update reliability', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    idleController.isIdle = false;
  });

  afterEach(() => {
    vi.useRealTimers();
    idleController.isIdle = false;
  });

  it('preserves chosen_order when incoming updateMessageReactions has pFlags.min', () => {
    const message = {
      _: 'message',
      id: 100,
      mid: 4294967396,
      peerId: -1405927991,
      pFlags: {},
      reactions: {
        _: 'messageReactions',
        pFlags: {},
        results: [
          {_: 'reactionCount', reaction: {_: 'reactionEmoji', emoticon: '👏'}, count: 22, chosen_order: 1},
          {_: 'reactionCount', reaction: {_: 'reactionEmoji', emoticon: '🔥'}, count: 3, chosen_order: 2}
        ]
      }
    };

    const manager = Object.create(AppMessagesManager.prototype);
    manager.appMessagesIdsManager = {generateMessageId: (id) => id ? 4294967296 + id : 0};
    manager.appPeersManager = {getPeerId: () => -1405927991};
    manager.getMonoforumThreadId = () => undefined;
    manager.getMessageByPeer = () => message;
    manager.pushBatchUpdate = vi.fn();
    manager.modifyMessage = (msg, cb) => cb(msg);

    // Server sends `min: true` channel reaction update without chosen_order
    manager.onUpdateMessageReactions({
      _: 'updateMessageReactions',
      peer: {_: 'peerChannel', channel_id: 1405927991},
      msg_id: 100,
      reactions: {
        _: 'messageReactions',
        pFlags: {min: true},
        results: [
          {_: 'reactionCount', reaction: {_: 'reactionEmoji', emoticon: '👏'}, count: 45},
          {_: 'reactionCount', reaction: {_: 'reactionEmoji', emoticon: '🔥'}, count: 5},
          {_: 'reactionCount', reaction: {_: 'reactionEmoji', emoticon: '👍'}, count: 3}
        ]
      }
    });

    expect(message.reactions.results[0]).toMatchObject({count: 45, chosen_order: 1});
    expect(message.reactions.results[1]).toMatchObject({count: 5, chosen_order: 2});
    expect(message.reactions.results[2].chosen_order).toBeUndefined();
  });

  it('recovers from polling errors, chunks >50 mids, pauses while idle/parked, and refreshes on resume', async() => {
    const mw = getMiddleware();
    const container = document.createElement('div');
    container.className = 'chat active';
    const rendered = Array.from({length: 65}, (_, i) => `-100_${i + 1}`);
    const messagesByFullMid = new Map(rendered.map((fm, i) => [fm, {_: 'message', peerId: -100, mid: i + 1}]));

    let calls = 0;
    const getMessagesReactions = vi.fn(async(_peerId, mids) => {
      calls++;
      if(calls === 1) {
        throw new Error('FLOOD_WAIT');
      }
      return mids.length;
    });

    const bubbles = {
      getMiddleware: () => mw.get(),
      chat: {
        isChannel: true,
        container,
        getMessage: (fm) => messagesByFullMid.get(fm)
      },
      getRenderedHistory: () => rendered,
      managers: ((__m) => { mockBackend({reactions: {...__m.appReactionsManager}}); return __m; })({
        appReactionsManager: {getMessagesReactions}
      }),
      setFetchReactionsInterval: BubblesPeerSetupMixin.setFetchReactionsInterval
    };

    const firstMsgSpy = vi.spyOn(apiManagerProxy, 'getGroupsFirstMessage').mockImplementation((m) => m);
    try {
      void bubbles.setFetchReactionsInterval(Promise.resolve());
      // First tick at 300ms: chunks 65 mids into 50 + 15, even though call #1 rejects
      await vi.advanceTimersByTimeAsync(350);
      expect(getMessagesReactions).toHaveBeenCalledTimes(2);
      expect(getMessagesReactions.mock.calls[0][1]).toHaveLength(50);
      expect(getMessagesReactions.mock.calls[1][1]).toHaveLength(15);

      // Despite the error on call #1, the 10s poll loop stays alive!
      await vi.advanceTimersByTimeAsync(10_000);
      expect(getMessagesReactions).toHaveBeenCalledTimes(4);

      // Parking chat pauses polling
      container.classList.remove('active');
      container.classList.add('is-warm-parked');
      await vi.advanceTimersByTimeAsync(12_000);
      expect(getMessagesReactions).toHaveBeenCalledTimes(4);

      // Activating warm chat + calling refreshReactionsNow refreshes immediately
      container.classList.remove('is-warm-parked');
      container.classList.add('active');
      bubbles.refreshReactionsNow();
      await vi.advanceTimersByTimeAsync(0);
      expect(getMessagesReactions).toHaveBeenCalledTimes(6);

      // Going idle pauses polling, returning to active refreshes immediately
      idleController.isIdle = true;
      await vi.advanceTimersByTimeAsync(12_000);
      expect(getMessagesReactions).toHaveBeenCalledTimes(6);

      idleController.isIdle = false;
      await vi.advanceTimersByTimeAsync(0);
      expect(getMessagesReactions).toHaveBeenCalledTimes(8);
    } finally {
      firstMsgSpy.mockRestore();
      mw.destroy();
    }
  });
});
