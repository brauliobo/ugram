import {describe, expect, it} from 'vitest';
import SlicedArray, {SliceEnd} from '@helpers/slicedArray';
import {createSwrChatHarness, seedSwrChatFixture} from './swrChatE2eHarness';

function historyStorage(mids) {
  const history = new SlicedArray();
  history.insertSlice(mids);
  history.first.setEnd(SliceEnd.Bottom);
  return {count: mids.length, history, maxId: mids[0]};
}

describe('mocked SWR chat e2e harness', () => {
  it('paints chrome, dialogs and unread from seeded snapshots', () => {
    const harness = createSwrChatHarness(seedSwrChatFixture());
    const chrome = harness.paintChrome(101);
    expect(chrome.canSend).toBe(true);
    expect(chrome.peerMuted).toBe(true);
    expect(chrome.autoDeletePeriod).toBe(3600);
    expect(chrome.scheduledMids).toEqual([7, 8]);
    expect(chrome.fullPeer.about).toBe('bio');
    expect(harness.paintDialogs(0).map(({peerId}) => peerId)).toEqual([101, 102]);
    expect(harness.paintDialogs(5).map(({peerId}) => peerId)).toEqual([102]);
    expect(harness.paintTopics(102).map(({id}) => id)).toEqual([3]);
    expect(harness.paintUnread(101, {maxId: 12}).readMaxId).toBe(8);
  });

  it('treats a local history slice as a cached paint', () => {
    const harness = createSwrChatHarness(seedSwrChatFixture());
    const storage = historyStorage([12, 11, 10]);
    const painted = harness.paintHistory(storage, {limit: 2});
    expect(painted.cached).toBe(true);
    expect(painted.slice.history).toEqual([12, 11]);
  });

  it('keeps a stale chrome snapshot when a later dialog update arrives', () => {
    const harness = createSwrChatHarness(seedSwrChatFixture());
    const first = harness.paintChrome(101);
    harness.dialogs.reconcileDialog(101, {
      ...harness.dialogs.getDialog(101),
      unread_count: 9
    });
    expect(first.dialog).toBe(harness.paintChrome(101).dialog);
    expect(first.dialog.unread_count).toBe(9);
  });
});
