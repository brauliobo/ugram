import {
  isPickUserNavigationKey,
  movePickUserSelection,
  normalizePickUserMultiSelect
} from '@components/popups/pickUserModel';
import {
  createForwardFooterController,
  updateForwardSelection
} from '@components/popups/forwardShareSelection';

describe('pick user model', () => {
  it('normalizes all existing selection modes without changing their public values', () => {
    expect(normalizePickUserMultiSelect(true)).toBe('enabled');
    expect(normalizePickUserMultiSelect(false)).toBe('disabled');
    expect(normalizePickUserMultiSelect('hidden')).toBe('hidden');
    expect(normalizePickUserMultiSelect()).toBe('disabled');
  });

  it('publishes framework-neutral footer modes and paid-message totals', () => {
    const controller = createForwardFooterController({
      canCopyLink: true,
      copyLink() {},
      getStarsAmountByPeer: () => new Map([[2, 3]]),
      maxMessageLength: 10,
      messageCount: 2,
      send() {},
      setSendButton() {}
    });
    const snapshots = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));
    expect(controller.getSnapshot().mode).toBe('copy-link');
    controller.setSelectedPeerIds([2]);
    expect(controller.getSnapshot()).toMatchObject({mode: 'send', totalStars: 6});
    controller.setMessageLength(11);
    expect(controller.getSnapshot()).toMatchObject({hasMessage: true, totalStars: 12});
    expect(snapshots).toHaveLength(2);
  });

  it('moves deterministically through rows from the search field and row focus', () => {
    expect(movePickUserSelection(-1, 'ArrowDown', 5)).toBe(0);
    expect(movePickUserSelection(-1, 'ArrowUp', 5)).toBe(4);
    expect(movePickUserSelection(2, 'Home', 5)).toBe(0);
    expect(movePickUserSelection(2, 'End', 5)).toBe(4);
    expect(movePickUserSelection(4, 'PageDown', 5)).toBe(4);
    expect(isPickUserNavigationKey('ArrowDown')).toBe(true);
    expect(isPickUserNavigationKey('Enter')).toBe(false);
  });

  it('keeps peer and topic selection stable across toggles', () => {
    const peer = {key: '1', peerId: 1};
    const topic = {key: '-2_10', peerId: -2, threadId: 10};
    const selected = updateForwardSelection([], peer, true);
    expect(updateForwardSelection(selected, topic, true)).toEqual([peer, topic]);
    expect(updateForwardSelection([peer, topic], peer, false)).toEqual([topic]);
  });
});
