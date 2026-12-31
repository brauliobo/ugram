import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  setReservedStars: vi.fn(),
  showUndoablePaidTooltip: vi.fn(),
  createPopup: vi.fn(),
  dispatchEventSingle: vi.fn(),
  sendReaction: vi.fn(),
  pendingPaidReactions: new Map(),
  sentAbortReason: Symbol('Reaction was sent')
}));

vi.mock('@lib/rootScope', () => ({
  default: {
    dispatchEventSingle: mocks.dispatchEventSingle
  }
}));
vi.mock('@appManagers/constants', () => ({SEND_PAID_WITH_STARS_DELAY: 5000}));
vi.mock('@helpers/mediaSizes', () => ({default: {activeScreen: 0}, ScreenSize: {medium: 1}}));
vi.mock('@lib/apiManagerProxy', () => ({default: {isPremiumPurchaseBlocked: vi.fn(() => false)}}));
vi.mock('@stores/stars', () => ({setReservedStars: mocks.setReservedStars}));
vi.mock('@components/popups', () => ({default: {createPopup: mocks.createPopup}}));
vi.mock('@components/popups/stars', () => ({default: class PopupStars {}}));
vi.mock('@components/chat/reactions', () => ({
  getPendingPaidReactionKey: (message) => `${message.peerId}_${message.mid}`,
  PENDING_PAID_REACTION_SENT_ABORT_REASON: mocks.sentAbortReason,
  PENDING_PAID_REACTIONS: mocks.pendingPaidReactions
}));
vi.mock('@components/chat/undoablePaidTooltip.js', () => ({
  default: mocks.showUndoablePaidTooltip,
  paidReactionLangKeys: {title: 'PaidReaction'}
}));
vi.mock('@components/popups/newMedia', () => ({getCurrentNewMediaPopup: () => undefined}));
vi.mock('@components/chat/chatChrome', () => ({readChatChromeSnapshot: vi.fn(() => ({}))}));
vi.mock('@components/appNavigationController', () => ({default: {}}));
vi.mock('@components/sidebarLeft', () => ({LEFT_COLUMN_ACTIVE_CLASSNAME: 'is-left-column-shown'}));
vi.mock('@backend', () => ({
  default: {
    reactions: {
      sendReaction: mocks.sendReaction
    },
    model: {
      reaction: {
        isPaid: (r) => r?._ === 'reactionPaid'
      }
    }
  }
}));

import {actionMethods} from '@components/chat/chat/actions';

describe('chat/actions.js sendReaction paid-reaction optimistic, undo, and abort contract', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.setReservedStars.mockReset();
    mocks.showUndoablePaidTooltip.mockReset();
    mocks.createPopup.mockReset();
    mocks.dispatchEventSingle.mockReset();
    mocks.sendReaction.mockReset();
    mocks.pendingPaidReactions.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function createChatHost(starsBalance = 100) {
    const storedMessage = {_: 'message', peerId: -100, mid: 42, reactions: undefined};
    return {
      peerId: -100,
      stars: () => starsBalance,
      getMessageByPeer: vi.fn(() => storedMessage),
      sendReaction: actionMethods.sendReaction,
      storedMessage
    };
  }

  it('applies optimistic paid reaction, accumulates clicks, and sends after delay without releasing reserved stars', async() => {
    const host = createChatHost(100);
    const message = {_: 'message', peerId: -100, mid: 42, reactions: undefined};
    const optimisticReactions = {
      _: 'messageReactions',
      results: [{_: 'reactionCount', reaction: {_: 'reactionPaid'}, count: 0}]
    };
    mocks.sendReaction.mockResolvedValue(optimisticReactions);

    const options = {message, reaction: {_: 'reactionPaid'}, count: 1};
    await host.sendReaction(options);

    // 1. Stars reserved + tooltip shown once + optimistic preview requested with count: 0, onlyReturn: true
    expect(mocks.setReservedStars).toHaveBeenCalledTimes(1);
    expect(mocks.setReservedStars.mock.calls[0][0](0)).toBe(1);
    expect(mocks.showUndoablePaidTooltip).toHaveBeenCalledTimes(1);
    expect(mocks.sendReaction).toHaveBeenCalledWith({
      ...options,
      count: 0,
      onlyReturn: true
    });

    // 2. Current behaviour: mutates message.reactions and dispatches messages_reactions with changedResults[0]
    expect(message.reactions).toBe(optimisticReactions);
    expect(mocks.dispatchEventSingle).toHaveBeenCalledWith('messages_reactions', [{
      message,
      changedResults: [optimisticReactions.results[0]],
      removedResults: []
    }]);
    expect(mocks.pendingPaidReactions.get('-100_42')?.count()).toBe(1);

    // 3. Second click accumulates count and does not open a second tooltip
    await host.sendReaction({...options, count: 2});
    expect(mocks.showUndoablePaidTooltip).toHaveBeenCalledTimes(1);
    expect(mocks.pendingPaidReactions.get('-100_42')?.count()).toBe(3);
    expect(mocks.setReservedStars).toHaveBeenCalledTimes(2);
    expect(mocks.setReservedStars.mock.calls[1][0](1)).toBe(3);

    // 4. After SEND_PAID_WITH_STARS_DELAY, sends total accumulated count, clears pending, keeps reserved stars
    mocks.dispatchEventSingle.mockClear();
    mocks.sendReaction.mockClear();
    mocks.setReservedStars.mockClear();

    vi.advanceTimersByTime(5000);

    expect(mocks.pendingPaidReactions.has('-100_42')).toBe(false);
    expect(mocks.setReservedStars).not.toHaveBeenCalled();
    expect(mocks.dispatchEventSingle).toHaveBeenCalledWith('messages_reactions', [{
      message: host.storedMessage,
      changedResults: [],
      removedResults: []
    }]);
    expect(mocks.sendReaction).toHaveBeenCalledWith({
      ...options,
      count: 3
    });
  });

  it('releases reserved stars and suppresses network send when user triggers undo', async() => {
    const host = createChatHost(100);
    const message = {_: 'message', peerId: -100, mid: 42, reactions: undefined};
    const optimisticReactions = {
      _: 'messageReactions',
      results: [{_: 'reactionCount', reaction: {_: 'reactionPaid'}, count: 0}]
    };
    mocks.sendReaction.mockResolvedValue(optimisticReactions);

    await host.sendReaction({message, reaction: {_: 'reactionPaid'}, count: 4});
    const {onUndo} = mocks.showUndoablePaidTooltip.mock.calls[0][0];

    mocks.dispatchEventSingle.mockClear();
    mocks.sendReaction.mockClear();
    mocks.setReservedStars.mockClear();

    onUndo();

    expect(mocks.pendingPaidReactions.has('-100_42')).toBe(false);
    expect(mocks.setReservedStars).toHaveBeenCalledTimes(1);
    expect(mocks.setReservedStars.mock.calls[0][0](4)).toBe(0);
    expect(mocks.dispatchEventSingle).toHaveBeenCalledWith('messages_reactions', [{
      message: host.storedMessage,
      changedResults: [],
      removedResults: []
    }]);

    // Timer must be cancelled so no network send fires later
    vi.advanceTimersByTime(10000);
    expect(mocks.sendReaction).not.toHaveBeenCalled();
  });

  it('aborts pending paid reaction and opens PopupStars when balance is insufficient', async() => {
    const host = createChatHost(2);
    const message = {_: 'message', peerId: -100, mid: 42, reactions: undefined};
    mocks.sendReaction.mockResolvedValue({
      _: 'messageReactions',
      results: [{_: 'reactionCount', reaction: {_: 'reactionPaid'}, count: 0}]
    });

    await host.sendReaction({message, reaction: {_: 'reactionPaid'}, count: 2});
    mocks.sendReaction.mockClear();
    mocks.setReservedStars.mockClear();
    mocks.dispatchEventSingle.mockClear();

    // Next click needs 3 stars total > balance 2
    await host.sendReaction({message, reaction: {_: 'reactionPaid'}, count: 1});

    expect(mocks.pendingPaidReactions.has('-100_42')).toBe(false);
    expect(mocks.setReservedStars).toHaveBeenCalledTimes(1);
    expect(mocks.setReservedStars.mock.calls[0][0](2)).toBe(0);
    expect(mocks.dispatchEventSingle).toHaveBeenCalledWith('messages_reactions', [{
      message: host.storedMessage,
      changedResults: [],
      removedResults: []
    }]);
    expect(mocks.createPopup).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({
      itemPrice: 1,
      purpose: 'reaction',
      peerId: -100,
      spendPurposePeerId: -100
    }));
    expect(mocks.sendReaction).not.toHaveBeenCalled();
  });
});
