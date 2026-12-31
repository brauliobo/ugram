import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  setReservedStars: vi.fn(),
  showUndoablePaidTooltip: vi.fn(),
  createPopup: vi.fn(),
  sendReaction: vi.fn(),
  applyLocalReactions: vi.fn(),
  revertLocalReactions: vi.fn(),
  pendingPaidReactions: new Map(),
  sentAbortReason: Symbol('Reaction was sent')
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
      sendReaction: mocks.sendReaction,
      applyLocalReactions: mocks.applyLocalReactions,
      revertLocalReactions: mocks.revertLocalReactions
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
    mocks.sendReaction.mockReset();
    mocks.applyLocalReactions.mockReset();
    mocks.revertLocalReactions.mockReset();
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

  it('applies optimistic paid reaction via backend command without mutating frozen message, accumulates clicks, and sends after delay', async() => {
    const host = createChatHost(100);
    const message = Object.freeze({_: 'message', peerId: -100, mid: 42, reactions: undefined});
    const optimisticReactions = {
      _: 'messageReactions',
      results: [{_: 'reactionCount', reaction: {_: 'reactionPaid'}, count: 0}]
    };
    mocks.applyLocalReactions.mockResolvedValue(optimisticReactions);

    const options = {message, reaction: {_: 'reactionPaid'}, count: 1};
    await host.sendReaction(options);

    // 1. Stars reserved + tooltip shown once + optimistic preview delegated to backend.reactions.applyLocalReactions
    expect(mocks.setReservedStars).toHaveBeenCalledTimes(1);
    expect(mocks.setReservedStars.mock.calls[0][0](0)).toBe(1);
    expect(mocks.showUndoablePaidTooltip).toHaveBeenCalledTimes(1);
    expect(mocks.applyLocalReactions).toHaveBeenCalledWith(options);
    expect(mocks.sendReaction).not.toHaveBeenCalled();

    // 2. Message entity is NOT mutated in UI
    expect(message.reactions).toBeUndefined();
    expect(mocks.pendingPaidReactions.get('-100_42')?.count()).toBe(1);

    // 3. Second click accumulates count and does not open a second tooltip
    await host.sendReaction({...options, count: 2});
    expect(mocks.showUndoablePaidTooltip).toHaveBeenCalledTimes(1);
    expect(mocks.pendingPaidReactions.get('-100_42')?.count()).toBe(3);
    expect(mocks.setReservedStars).toHaveBeenCalledTimes(2);
    expect(mocks.setReservedStars.mock.calls[1][0](1)).toBe(3);

    // 4. After SEND_PAID_WITH_STARS_DELAY, sends total accumulated count, clears pending, keeps reserved stars
    mocks.revertLocalReactions.mockClear();
    mocks.sendReaction.mockClear();
    mocks.setReservedStars.mockClear();

    vi.advanceTimersByTime(5000);

    expect(mocks.pendingPaidReactions.has('-100_42')).toBe(false);
    expect(mocks.setReservedStars).not.toHaveBeenCalled();
    expect(mocks.revertLocalReactions).toHaveBeenCalledWith(-100, 42, {
      keepCurrent: true,
      keepBackup: true
    });
    expect(mocks.sendReaction).toHaveBeenCalledWith({
      ...options,
      count: 3
    });
  });

  it('releases reserved stars, reverts local reactions via backend command, and suppresses network send when user triggers undo', async() => {
    const host = createChatHost(100);
    const message = Object.freeze({_: 'message', peerId: -100, mid: 42, reactions: undefined});
    const optimisticReactions = {
      _: 'messageReactions',
      results: [{_: 'reactionCount', reaction: {_: 'reactionPaid'}, count: 0}]
    };
    mocks.applyLocalReactions.mockResolvedValue(optimisticReactions);

    await host.sendReaction({message, reaction: {_: 'reactionPaid'}, count: 4});
    const {onUndo} = mocks.showUndoablePaidTooltip.mock.calls[0][0];

    mocks.revertLocalReactions.mockClear();
    mocks.sendReaction.mockClear();
    mocks.setReservedStars.mockClear();

    onUndo();

    expect(mocks.pendingPaidReactions.has('-100_42')).toBe(false);
    expect(mocks.setReservedStars).toHaveBeenCalledTimes(1);
    expect(mocks.setReservedStars.mock.calls[0][0](4)).toBe(0);
    expect(mocks.revertLocalReactions).toHaveBeenCalledWith(-100, 42, {
      keepCurrent: false,
      keepBackup: false
    });

    // Timer must be cancelled so no network send fires later
    vi.advanceTimersByTime(10000);
    expect(mocks.sendReaction).not.toHaveBeenCalled();
  });

  it('aborts pending paid reaction, reverts local reactions, and opens PopupStars when balance is insufficient', async() => {
    const host = createChatHost(2);
    const message = Object.freeze({_: 'message', peerId: -100, mid: 42, reactions: undefined});
    mocks.applyLocalReactions.mockResolvedValue({
      _: 'messageReactions',
      results: [{_: 'reactionCount', reaction: {_: 'reactionPaid'}, count: 0}]
    });

    await host.sendReaction({message, reaction: {_: 'reactionPaid'}, count: 2});
    mocks.sendReaction.mockClear();
    mocks.setReservedStars.mockClear();
    mocks.revertLocalReactions.mockClear();

    // Next click needs 3 stars total > balance 2
    await host.sendReaction({message, reaction: {_: 'reactionPaid'}, count: 1});

    expect(mocks.pendingPaidReactions.has('-100_42')).toBe(false);
    expect(mocks.setReservedStars).toHaveBeenCalledTimes(1);
    expect(mocks.setReservedStars.mock.calls[0][0](2)).toBe(0);
    expect(mocks.revertLocalReactions).toHaveBeenCalledWith(-100, 42, {
      keepCurrent: false,
      keepBackup: false
    });
    expect(mocks.createPopup).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({
      itemPrice: 1,
      purpose: 'reaction',
      peerId: -100,
      spendPurposePeerId: -100
    }));
    expect(mocks.sendReaction).not.toHaveBeenCalled();
  });
});
