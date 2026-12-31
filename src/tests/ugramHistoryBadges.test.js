import {afterEach, describe, expect, test, vi} from 'vitest';

vi.mock('@lib/mainWorker/mainMessagePort', () => ({
  default: {
    getInstance: () => ({invokeVoid: vi.fn()})
  }
}));

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getChat: () => undefined,
    getUser: () => undefined,
    getPeer: () => undefined,
    getMessageByPeer: () => undefined,
    isForum: () => false,
    isBotforum: () => false,
    updateTabState: () => {},
    getAppConfig: () => Promise.resolve({})
  }
}));

import {
  applyUgramHistoryBadge,
  decorateUgramHistoryBadge,
  invalidateUgramHistorySummaryCache,
  markBubbleUgramDeleted
} from '@components/chat/ugramHistory';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createBubbleFixture({withNativeEdited = false} = {}) {
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  const timeSpan = document.createElement('span');
  timeSpan.className = 'time';
  const timeInner = document.createElement('div');
  timeInner.className = 'time-inner';
  if(withNativeEdited) {
    const editedOuter = document.createElement('i');
    editedOuter.className = 'time-edited time-part';
    timeSpan.append(editedOuter);
    const editedInner = document.createElement('i');
    editedInner.className = 'time-edited time-part';
    timeInner.append(editedInner);
  }
  timeSpan.append('12:34', timeInner);
  timeInner.append('12:34');
  bubble.append(timeSpan);
  bubble.timeSpan = timeSpan;
  document.body.append(bubble);
  return {bubble, timeSpan, timeInner};
}

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
  document.body.innerHTML = '';
  invalidateUgramHistorySummaryCache();
});

describe('ugram history badges — edited + deleted coexistence', () => {
  test('edited-only message renders edited badge and has-ugram-edit without deleted badge', () => {
    const {bubble, timeSpan, timeInner} = createBubbleFixture({withNativeEdited: true});

    applyUgramHistoryBadge(bubble, timeSpan, {edits: 2, deletions: 0});

    expect(bubble.classList.contains('has-ugram-history')).toBe(true);
    expect(bubble.classList.contains('has-ugram-edit')).toBe(true);
    expect(bubble.classList.contains('has-ugram-deletion')).toBe(false);
    expect(bubble.classList.contains('is-ugram-deleted')).toBe(false);

    for(const target of [timeSpan, timeInner]) {
      const edited = target.querySelector(':scope > .time-ugram-history-edited');
      const deleted = target.querySelector(':scope > .time-ugram-history-deleted');
      expect(edited).not.toBeNull();
      expect(edited.dataset.ugramEdits).toBe('2');
      expect(edited.querySelector('.time-ugram-history-icon')).not.toBeNull();
      expect(deleted).toBeNull();
    }
  });

  test('deleted-only message renders deleted badge and is-ugram-deleted without edited badge', () => {
    const {bubble, timeSpan, timeInner} = createBubbleFixture();

    applyUgramHistoryBadge(bubble, timeSpan, {edits: 0, deletions: 1});

    expect(bubble.classList.contains('has-ugram-history')).toBe(true);
    expect(bubble.classList.contains('has-ugram-edit')).toBe(false);
    expect(bubble.classList.contains('has-ugram-deletion')).toBe(true);
    expect(bubble.classList.contains('is-ugram-deleted')).toBe(true);

    for(const target of [timeSpan, timeInner]) {
      const edited = target.querySelector(':scope > .time-ugram-history-edited');
      const deleted = target.querySelector(':scope > .time-ugram-history-deleted');
      expect(edited).toBeNull();
      expect(deleted).not.toBeNull();
      expect(deleted.dataset.ugramDeleted).toBe('1');
      expect(deleted.querySelector('.time-ugram-history-icon')).not.toBeNull();
    }
  });

  test('edited + deleted message renders both edited and deleted badges side by side in deterministic order', () => {
    const {bubble, timeSpan, timeInner} = createBubbleFixture({withNativeEdited: true});

    applyUgramHistoryBadge(bubble, timeSpan, {edits: 3, deletions: 1});

    expect(bubble.classList.contains('has-ugram-history')).toBe(true);
    expect(bubble.classList.contains('has-ugram-edit')).toBe(true);
    expect(bubble.classList.contains('has-ugram-deletion')).toBe(true);
    expect(bubble.classList.contains('is-ugram-deleted')).toBe(true);

    for(const target of [timeSpan, timeInner]) {
      const badges = [...target.querySelectorAll(':scope > .time-ugram-history')];
      expect(badges).toHaveLength(2);
      expect(badges[0].classList.contains('time-ugram-history-edited')).toBe(true);
      expect(badges[0].dataset.ugramEdits).toBe('3');
      expect(badges[1].classList.contains('time-ugram-history-deleted')).toBe(true);
      expect(badges[1].dataset.ugramDeleted).toBe('1');
      expect(badges[0].nextElementSibling).toBe(badges[1]);
    }
  });

  test('partial subsequent applyUgramHistoryBadge preserves prior edit/deletion info and deterministic order', () => {
    const {bubble, timeSpan, timeInner} = createBubbleFixture();

    applyUgramHistoryBadge(bubble, timeSpan, {edits: 0, deletions: 1});
    applyUgramHistoryBadge(bubble, timeSpan, {edits: 2, deletions: 0});

    expect(bubble.classList.contains('has-ugram-edit')).toBe(true);
    expect(bubble.classList.contains('is-ugram-deleted')).toBe(true);
    for(const target of [timeSpan, timeInner]) {
      const badges = [...target.querySelectorAll(':scope > .time-ugram-history')];
      expect(badges).toHaveLength(2);
      expect(badges[0].classList.contains('time-ugram-history-edited')).toBe(true);
      expect(badges[0].dataset.ugramEdits).toBe('2');
      expect(badges[1].classList.contains('time-ugram-history-deleted')).toBe(true);
      expect(badges[0].nextElementSibling).toBe(badges[1]);
    }
  });

  test('markBubbleUgramDeleted preserves existing edited badge count on live-edited bubble', () => {
    const {bubble, timeSpan, timeInner} = createBubbleFixture({withNativeEdited: true});
    const managers = ((__m) => { mockBackend({history: {...__m.appUgramManager}}); return __m; })({appUgramManager: {getMessageHistory: vi.fn().mockResolvedValue([])}});
    const message = {_: 'message', peerId: 500, mid: 12, message: 'after edit', edit_date: 1700000100};

    applyUgramHistoryBadge(bubble, timeSpan, {edits: 4, deletions: 0}, {managers, message});
    markBubbleUgramDeleted(bubble, message);

    expect(bubble.classList.contains('has-ugram-edit')).toBe(true);
    expect(bubble.classList.contains('has-ugram-deletion')).toBe(true);
    expect(bubble.classList.contains('is-ugram-deleted')).toBe(true);
    expect(bubble._ugramContext?.managers).toBe(managers);

    for(const target of [timeSpan, timeInner]) {
      const badges = [...target.querySelectorAll(':scope > .time-ugram-history')];
      expect(badges).toHaveLength(2);
      expect(badges[0].classList.contains('time-ugram-history-edited')).toBe(true);
      expect(badges[0].dataset.ugramEdits).toBe('4');
      expect(badges[1].classList.contains('time-ugram-history-deleted')).toBe(true);
      expect(badges[1].dataset.ugramDeleted).toBe('1');
    }
  });

  test('markBubbleUgramDeleted preserves edited badge when message has edit_date without prior edit summary', () => {
    const {bubble, timeSpan, timeInner} = createBubbleFixture();
    const message = {_: 'message', peerId: 501, mid: 13, message: 'edited then deleted', edit_date: 1700000200};

    markBubbleUgramDeleted(bubble, message);

    expect(bubble.classList.contains('has-ugram-edit')).toBe(true);
    expect(bubble.classList.contains('is-ugram-deleted')).toBe(true);

    for(const target of [timeSpan, timeInner]) {
      const badges = [...target.querySelectorAll(':scope > .time-ugram-history')];
      expect(badges).toHaveLength(2);
      expect(badges[0].classList.contains('time-ugram-history-edited')).toBe(true);
      expect(badges[0].dataset.ugramEdits).toBe('1');
      expect(badges[1].classList.contains('time-ugram-history-deleted')).toBe(true);
      expect(badges[1].dataset.ugramDeleted).toBe('1');
    }
  });

  test('decorateUgramHistoryBadge keeps edited badge on deleted message with edit_date even without local edit logs', async() => {
    const {bubble, timeSpan, timeInner} = createBubbleFixture({withNativeEdited: true});
    const message = {_: 'message', peerId: 502, mid: 14, message: 'edited earlier', edit_date: 1700000300};

    decorateUgramHistoryBadge({
      managers: ((__m) => { mockBackend({history: {...__m.appUgramManager}}); return __m; })({
        appUgramManager: {
          getPeerHistorySummaryMap: async() => ({'14': {edits: 0, deletions: 1}})
        }
      }),
      bubble,
      message,
      timeSpan,
      middleware: () => true
    });
    await flushMicrotasks();

    expect(bubble.classList.contains('has-ugram-edit')).toBe(true);
    expect(bubble.classList.contains('is-ugram-deleted')).toBe(true);
    for(const target of [timeSpan, timeInner]) {
      const edited = target.querySelector(':scope > .time-ugram-history-edited');
      const deleted = target.querySelector(':scope > .time-ugram-history-deleted');
      expect(edited).not.toBeNull();
      expect(edited.dataset.ugramEdits).toBe('1');
      expect(deleted).not.toBeNull();
      expect(deleted.dataset.ugramDeleted).toBe('1');
    }
  });

  test('decorateUgramHistoryBadge optimistically paints first edit synchronously and reconciles count on resolve', async() => {
    const {bubble, timeSpan, timeInner} = createBubbleFixture({withNativeEdited: true});
    const message = {_: 'message', peerId: 504, mid: 16, message: 'edited once', edit_date: 1700000600};
    let resolveSummary;
    const summaryPromise = new Promise((resolve) => {
      resolveSummary = resolve;
    });

    decorateUgramHistoryBadge({
      managers: ((__m) => { mockBackend({history: {...__m.appUgramManager}}); return __m; })({
        appUgramManager: {
          getPeerHistorySummaryMap: () => summaryPromise
        }
      }),
      bubble,
      message,
      timeSpan,
      middleware: () => true
    });

    // Synchronous optimistic paint BEFORE worker resolves (no sideways jump 1-2 frames later)
    const syncOuterBadge = timeSpan.querySelector(':scope > .time-ugram-history-edited');
    const syncInnerBadge = timeInner.querySelector(':scope > .time-ugram-history-edited');
    expect(syncOuterBadge).not.toBeNull();
    expect(syncInnerBadge).not.toBeNull();
    expect(syncOuterBadge.dataset.ugramEdits).toBe('1');
    expect(syncInnerBadge.dataset.ugramEdits).toBe('1');

    // Reconcile exact count silently on the same DOM badge nodes
    resolveSummary({'16': {edits: 3, deletions: 0}});
    await flushMicrotasks();

    expect(timeSpan.querySelector(':scope > .time-ugram-history-edited')).toBe(syncOuterBadge);
    expect(timeInner.querySelector(':scope > .time-ugram-history-edited')).toBe(syncInnerBadge);
    expect(syncOuterBadge.dataset.ugramEdits).toBe('3');
    expect(syncInnerBadge.title).toBe('Edited (3 edits)');
  });

  test('hovering edited badge shows edit diffs and hovering deleted badge shows deleted info on edited+deleted message', async() => {
    const {bubble, timeSpan, timeInner} = createBubbleFixture();
    const message = {_: 'message', peerId: 503, mid: 15, message: 'v2 text', edit_date: 1700000400};
    const records = [
      {
        id: 'edit-1',
        type: 'messageEdit',
        createdAt: 1700000400000,
        payload: {
          peerId: 503,
          mid: 15,
          before: {_: 'message', message: 'v1 text'},
          after: {_: 'message', message: 'v2 text'}
        }
      },
      {
        id: 'del-1',
        type: 'messageDeletion',
        createdAt: 1700000500000,
        payload: {
          peerId: 503,
          mid: 15,
          message: {_: 'message', message: 'v2 text'}
        }
      }
    ];
    const getMessageHistory = vi.fn().mockResolvedValue(records);
    const managers = ((__m) => { mockBackend({history: {...__m.appUgramManager}}); return __m; })({appUgramManager: {getMessageHistory}});

    applyUgramHistoryBadge(bubble, timeSpan, {edits: 1, deletions: 1}, {managers, message});

    const editedBadge = timeInner.querySelector(':scope > .time-ugram-history-edited');
    const deletedBadge = timeInner.querySelector(':scope > .time-ugram-history-deleted');
    expect(editedBadge).not.toBeNull();
    expect(deletedBadge).not.toBeNull();

    editedBadge.dispatchEvent(new MouseEvent('mouseenter', {bubbles: true}));
    await flushMicrotasks();

    let tooltip = document.querySelector('.ugram-history-tooltip');
    expect(tooltip).not.toBeNull();
    expect(tooltip.querySelector('.ugram-history-tooltip__title')?.textContent).toBe('Edited 1 time');
    expect(tooltip.querySelector('.ugram-history-tooltip__diff')?.textContent).toBe('v1 text → v2 text');

    editedBadge.dispatchEvent(new MouseEvent('mouseleave', {bubbles: true}));
    expect(document.querySelector('.ugram-history-tooltip')).toBeNull();

    deletedBadge.dispatchEvent(new MouseEvent('mouseenter', {bubbles: true}));
    await flushMicrotasks();

    tooltip = document.querySelector('.ugram-history-tooltip');
    expect(tooltip).not.toBeNull();
    expect(tooltip.querySelector('.ugram-history-tooltip__title')?.textContent).toBe('Deleted message (kept locally)');
    expect(tooltip.querySelector('.ugram-history-tooltip__diff')?.textContent).toBe('v2 text');

    deletedBadge.dispatchEvent(new MouseEvent('mouseleave', {bubbles: true}));
    expect(document.querySelector('.ugram-history-tooltip')).toBeNull();
  });
});
