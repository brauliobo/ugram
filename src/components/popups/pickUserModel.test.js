import {
  isPickUserNavigationKey,
  movePickUserSelection,
  normalizePickUserMultiSelect
} from '@components/popups/pickUserModel';
import {updateForwardSelection} from '@components/popups/forwardShareSelection';

describe('pick user model', () => {
  it('normalizes all existing selection modes without changing their public values', () => {
    expect(normalizePickUserMultiSelect(true)).toBe('enabled');
    expect(normalizePickUserMultiSelect(false)).toBe('disabled');
    expect(normalizePickUserMultiSelect('hidden')).toBe('hidden');
    expect(normalizePickUserMultiSelect()).toBe('disabled');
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
