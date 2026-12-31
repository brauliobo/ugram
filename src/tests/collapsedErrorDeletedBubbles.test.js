import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test, vi} from 'vitest';

vi.hoisted(() => {
  window.matchMedia = () => ({matches: false});
});

vi.mock('@lib/apiManagerProxy', () => ({
  default: new Proxy({}, {get: () => vi.fn()})
}));

import ChatBubbles from '@components/chat/bubbles';
import {getIconContent} from '@components/icon';
import {formatSystemDateTime} from '@helpers/date/systemDateTime';
import rootScope from '@lib/rootScope';
import {
  applyScheduledBubbleCollapse,
  applyUgramHistoryBadge,
  clearCollapsedBubbleBar,
  ensureCollapsedBubbleBar,
  markBubbleUgramDeleted,
  syncGroupedDeletedBubbles
} from '@components/chat/ugramHistory';
import AppUgramManager from '@/ugram/appManagers/appUgramManager';
import {processCssSegment} from '../../scripts/check-design-tokens.mjs';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createBubbleFixture({text = '', extraClasses = [], withTime = true, peerId, mid, senderId} = {}) {
  const bubble = document.createElement('div');
  bubble.classList.add('bubble', 'is-out', ...extraClasses);
  if(peerId !== undefined) {
    bubble.dataset.peerId = String(peerId);
  }
  if(mid !== undefined) {
    bubble.dataset.mid = String(mid);
  }
  if(senderId !== undefined) {
    bubble.dataset.ugramSenderId = String(senderId);
  }

  const wrapper = document.createElement('div');
  wrapper.className = 'bubble-content-wrapper';

  const content = document.createElement('div');
  content.className = 'bubble-content';

  const messageEl = document.createElement('div');
  messageEl.className = 'message';
  if(text) {
    messageEl.append(document.createTextNode(text));
  }

  if(withTime) {
    const timeSpan = document.createElement('span');
    timeSpan.className = 'time';
    const timeInner = document.createElement('div');
    timeInner.className = 'time-inner';
    timeInner.textContent = '12:34';
    timeSpan.append(timeInner);
    messageEl.append(timeSpan);
    bubble.timeSpan = timeSpan;
  }

  content.append(messageEl);
  wrapper.append(content);
  bubble.append(wrapper);

  return {bubble, wrapper, content, messageEl};
}

describe('collapsed errored, deleted, and scheduled bubbles', () => {
  test('deleted bubbles collapse by default with delete icon, label, and preview snippet', () => {
    const {bubble, content} = createBubbleFixture({
      text: 'This message was deleted by sender'
    });

    markBubbleUgramDeleted(bubble);
    markBubbleUgramDeleted(bubble);

    expect(bubble.classList.contains('is-ugram-deleted')).toBe(true);
    expect(bubble.classList.contains('is-ugram-collapsed')).toBe(true);
    expect(bubble.classList.contains('is-ugram-collapsed-expanded')).toBe(false);

    const bars = content.querySelectorAll(':scope > .ugram-collapsed-bar');
    expect(bars).toHaveLength(1);

    const bar = bars[0];
    expect(content.firstElementChild).toBe(bar);
    expect(bar.tagName).toBe('DIV');
    expect(bar.getAttribute('role')).toBe('group');
    expect(bar.querySelector('.ugram-collapsed-bar__main')?.tagName).toBe('BUTTON');
    expect(bar.querySelector('.ugram-collapsed-bar__clear')?.tagName).toBe('BUTTON');
    expect(bar.querySelector('.ugram-collapsed-bar__clear')?.dataset.ugramClearDeleted).toBe('1');
    expect(bar.classList.contains('ugram-collapsed-bar--deleted')).toBe(true);
    expect(bar.dataset.ugramCollapsedKind).toBe('deleted');
    expect(bar.getAttribute('aria-expanded')).toBe('false');
    const deletedIcon = bar.querySelector('.ugram-collapsed-bar__icon');
    expect(deletedIcon).not.toBeNull();
    expect(deletedIcon.textContent).toBe(getIconContent('delete'));
    expect(bar.querySelector('.ugram-collapsed-bar__label')?.textContent).toBe('Deleted message');
    expect(bar.querySelector('.ugram-collapsed-bar__preview')?.textContent).toBe('This message was deleted by sender');
    expect(bar.querySelector('.ugram-collapsed-bar__toggle-text')?.textContent).toBe('Show');
  });

  test('applyUgramHistoryBadge collapses deleted media messages with media preview label', () => {
    const {bubble} = createBubbleFixture({extraClasses: ['video']});
    const videoMessage = {
      _: 'message',
      mid: 55,
      peerId: 1001,
      message: '',
      media: {
        _: 'messageMediaDocument',
        document: {
          _: 'document',
          attributes: [{_: 'documentAttributeVideo'}]
        }
      }
    };

    applyUgramHistoryBadge(bubble, bubble.timeSpan, {edits: 0, deletions: 1}, {message: videoMessage});

    expect(bubble.classList.contains('is-ugram-collapsed')).toBe(true);
    const bar = bubble.querySelector('.ugram-collapsed-bar');
    expect(bar?.querySelector('.ugram-collapsed-bar__label')?.textContent).toBe('Deleted message');
    expect(bar?.querySelector('.ugram-collapsed-bar__preview')?.textContent).toBe('Video');
  });

  test('errored bubbles collapse via setBubbleSendingStatus and clear when retried or sent', () => {
    const {bubble, content} = createBubbleFixture({
      text: 'Large upload that failed to send'
    });

    ChatBubbles.prototype.setBubbleSendingStatus(bubble, 'error');

    expect(bubble.classList.contains('is-error')).toBe(true);
    expect(bubble.classList.contains('is-ugram-collapsed')).toBe(true);

    const bar = content.querySelector(':scope > .ugram-collapsed-bar');
    expect(bar).not.toBeNull();
    expect(bar.classList.contains('ugram-collapsed-bar--error')).toBe(true);
    const errorIcon = bar.querySelector('.ugram-collapsed-bar__icon');
    expect(errorIcon).not.toBeNull();
    expect(errorIcon.textContent).toBe(getIconContent('sendingerror'));
    expect(bar.querySelector('.ugram-collapsed-bar__label')?.textContent).toBe('Failed to send');
    expect(bar.querySelector('.ugram-collapsed-bar__preview')?.textContent).toBe('Large upload that failed to send');
    const clearErrorBtn = bar.querySelector('[data-ugram-clear-error="1"]');
    expect(clearErrorBtn).not.toBeNull();
    expect(clearErrorBtn.querySelector('.ugram-collapsed-bar__clear-text')?.textContent).toBe('Clear');

    for(const nextStatus of ['sending', 'sent', 'read']) {
      ChatBubbles.prototype.setBubbleSendingStatus(bubble, 'error');
      expect(bubble.classList.contains('is-ugram-collapsed')).toBe(true);
      expect(bubble.querySelector('.ugram-collapsed-bar')).not.toBeNull();

      ChatBubbles.prototype.setBubbleSendingStatus(bubble, nextStatus);
      expect(bubble.classList.contains('is-error')).toBe(false);
      expect(bubble.classList.contains('is-ugram-collapsed')).toBe(false);
      expect(bubble.classList.contains('is-ugram-collapsed-expanded')).toBe(false);
      expect(bubble.querySelector('.ugram-collapsed-bar')).toBeNull();
    }
  });

  test('setBubbleSendingStatus with non-error status preserves an existing deleted collapsed bar', () => {
    const {bubble} = createBubbleFixture({text: 'Kept locally after delete'});
    markBubbleUgramDeleted(bubble);

    ChatBubbles.prototype.setBubbleSendingStatus(bubble, 'read', true);

    expect(bubble.classList.contains('is-ugram-deleted')).toBe(true);
    expect(bubble.classList.contains('is-ugram-collapsed')).toBe(true);
    expect(bubble.querySelector('.ugram-collapsed-bar--deleted')).not.toBeNull();
  });

  test('scheduled bubbles collapse by default with schedule icon + formatted date and clear once sent', () => {
    const {bubble, content} = createBubbleFixture({text: 'Remind team about release'});
    const scheduledTs = Math.floor(new Date(2026, 11, 28, 22, 30, 0).getTime() / 1000);
    const scheduledMsg = {
      _: 'message',
      mid: 901,
      peerId: 2002,
      date: scheduledTs,
      message: 'Remind team about release',
      pFlags: {is_scheduled: true}
    };

    applyScheduledBubbleCollapse(bubble, scheduledMsg);

    expect(bubble.classList.contains('is-ugram-scheduled')).toBe(true);
    expect(bubble.classList.contains('is-ugram-collapsed')).toBe(true);
    expect(bubble.classList.contains('is-ugram-collapsed-expanded')).toBe(false);

    const bar = content.querySelector(':scope > .ugram-collapsed-bar');
    expect(bar).not.toBeNull();
    expect(bar.classList.contains('ugram-collapsed-bar--scheduled')).toBe(true);
    expect(bar.dataset.ugramCollapsedKind).toBe('scheduled');
    const scheduledIcon = bar.querySelector('.ugram-collapsed-bar__icon');
    expect(scheduledIcon).not.toBeNull();
    expect(scheduledIcon.textContent).toBe(getIconContent('schedule'));
    const expectedScheduledLabel = `Scheduled · ${formatSystemDateTime(scheduledTs * 1000, {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'})}`;
    expect(bar.querySelector('.ugram-collapsed-bar__label')?.textContent).toBe(expectedScheduledLabel);
    expect(bar.querySelector('.ugram-collapsed-bar__preview')?.textContent).toBe('Remind team about release');
    expect(bar.getAttribute('aria-expanded')).toBe('false');

    // Expand on click
    bar.click();
    expect(bubble.classList.contains('is-ugram-collapsed-expanded')).toBe(true);
    expect(bar.getAttribute('aria-expanded')).toBe('true');
    expect(bar.querySelector('.ugram-collapsed-bar__toggle-text')?.textContent).toBe('Hide');

    // Clearing when message is actually sent (!is_scheduled)
    applyScheduledBubbleCollapse(bubble, {...scheduledMsg, pFlags: {}});
    expect(bubble.classList.contains('is-ugram-scheduled')).toBe(false);
    expect(bubble.classList.contains('is-ugram-collapsed')).toBe(false);
    expect(bubble.classList.contains('is-ugram-collapsed-expanded')).toBe(false);
    expect(bubble.querySelector('.ugram-collapsed-bar')).toBeNull();
  });

  test('clicking .ugram-collapsed-bar toggles expanded state, updates aria-expanded, and stops propagation', () => {
    const {bubble} = createBubbleFixture({text: 'Expandable errored message'});
    const parentClickSpy = vi.fn();
    bubble.addEventListener('click', parentClickSpy);

    const bar = ensureCollapsedBubbleBar(bubble, 'error', 'Expandable errored message');
    expect(bar).not.toBeNull();
    expect(bubble.classList.contains('is-ugram-collapsed-expanded')).toBe(false);
    expect(bar.getAttribute('aria-expanded')).toBe('false');
    expect(bar.querySelector('.ugram-collapsed-bar__toggle-text')?.textContent).toBe('Show');

    bar.click();
    expect(parentClickSpy).not.toHaveBeenCalled();
    expect(bubble.classList.contains('is-ugram-collapsed-expanded')).toBe(true);
    expect(bar.getAttribute('aria-expanded')).toBe('true');
    expect(bar.querySelector('.ugram-collapsed-bar__toggle-text')?.textContent).toBe('Hide');

    // Re-running ensureCollapsedBubbleBar while expanded keeps it expanded and patches in place without recreating buttons
    const mainBtnBefore = bar.querySelector('.ugram-collapsed-bar__main');
    const clearBtnBefore = bar.querySelector('.ugram-collapsed-bar__clear');
    ensureCollapsedBubbleBar(bubble, 'error', 'Expandable errored message');
    expect(bar.querySelector('.ugram-collapsed-bar__main')).toBe(mainBtnBefore);
    expect(bar.querySelector('.ugram-collapsed-bar__clear')).toBe(clearBtnBefore);

    ensureCollapsedBubbleBar(bubble, 'error', 'Updated preview');
    expect(bar.querySelector('.ugram-collapsed-bar__main')).toBe(mainBtnBefore);
    expect(bar.querySelector('.ugram-collapsed-bar__clear')).toBe(clearBtnBefore);
    expect(bar.querySelector('.ugram-collapsed-bar__preview')?.textContent).toBe('Updated preview');
    expect(bubble.classList.contains('is-ugram-collapsed-expanded')).toBe(true);
    expect(bar.getAttribute('aria-expanded')).toBe('true');

    // Clicking again collapses back
    bar.click();
    expect(bubble.classList.contains('is-ugram-collapsed-expanded')).toBe(false);
    expect(bar.getAttribute('aria-expanded')).toBe('false');
    expect(bar.querySelector('.ugram-collapsed-bar__toggle-text')?.textContent).toBe('Show');

    clearCollapsedBubbleBar(bubble);
    expect(bubble.classList.contains('is-ugram-collapsed')).toBe(false);
    expect(bubble.querySelector('.ugram-collapsed-bar')).toBeNull();
  });

  test('normal and edited-only bubbles are not collapsed', () => {
    const {bubble} = createBubbleFixture({text: 'Normal edited message'});

    applyUgramHistoryBadge(bubble, bubble.timeSpan, {edits: 2, deletions: 0});
    ChatBubbles.prototype.setBubbleSendingStatus(bubble, 'read', true);
    applyScheduledBubbleCollapse(bubble, {_: 'message', pFlags: {}});

    expect(bubble.classList.contains('has-ugram-history')).toBe(true);
    expect(bubble.classList.contains('is-ugram-deleted')).toBe(false);
    expect(bubble.classList.contains('is-ugram-collapsed')).toBe(false);
    expect(bubble.querySelector('.ugram-collapsed-bar')).toBeNull();
  });

  test('groups 3 consecutive same-sender deleted bubbles across separate .bubbles-groups, expands all 3 on click, and collapses back', () => {
    const dateGroup = document.createElement('div');
    dateGroup.className = 'bubbles-date-group';
    const dateBubble = document.createElement('div');
    dateBubble.className = 'bubble service is-date';
    dateGroup.append(dateBubble);

    const peerId = -10012345;
    const senderId = 1444699326;
    const groups = [];
    const bubbles = [];

    for(let i = 0; i < 3; ++i) {
      const group = document.createElement('div');
      group.className = 'bubbles-group';
      const {bubble} = createBubbleFixture({
        text: `Deleted message #${i + 1}`,
        peerId,
        mid: 101 + i
      });
      const msg = {_: 'message', peerId, mid: 101 + i, fromId: senderId, message: `Deleted message #${i + 1}`};
      applyUgramHistoryBadge(bubble, bubble.timeSpan, {edits: 0, deletions: 1}, {message: msg});
      group.append(bubble);
      dateGroup.append(group);
      groups.push(group);
      bubbles.push(bubble);
    }

    document.body.append(dateGroup);
    try {
      syncGroupedDeletedBubbles(dateGroup);
      // Idempotent second call
      syncGroupedDeletedBubbles(dateGroup);

      const [b1, b2, b3] = bubbles;
      const [g1, g2, g3] = groups;

      expect(b1.dataset.ugramSenderId).toBe(String(senderId));
      expect(b1.dataset.ugramDeletedRunCount).toBe('3');
      expect(b1.classList.contains('is-ugram-deleted-grouped-hidden')).toBe(false);
      expect(b2.classList.contains('is-ugram-deleted-grouped-hidden')).toBe(true);
      expect(b3.classList.contains('is-ugram-deleted-grouped-hidden')).toBe(true);

      expect(g1.classList.contains('is-ugram-deleted-group-hidden')).toBe(false);
      expect(g2.classList.contains('is-ugram-deleted-group-hidden')).toBe(true);
      expect(g3.classList.contains('is-ugram-deleted-group-hidden')).toBe(true);

      const leaderBar = b1.querySelector('.ugram-collapsed-bar--deleted');
      expect(leaderBar.querySelector('.ugram-collapsed-bar__label')?.textContent).toBe('3 deleted messages');
      expect(leaderBar.querySelector('.ugram-collapsed-bar__preview')?.textContent).toBe('Deleted message #1');
      expect(leaderBar.querySelector('.ugram-collapsed-bar__toggle-text')?.textContent).toBe('Show');

      // Click main button to expand all 3
      leaderBar.querySelector('.ugram-collapsed-bar__main').click();

      expect(b1.classList.contains('is-ugram-collapsed-expanded')).toBe(true);
      expect(b2.classList.contains('is-ugram-collapsed-expanded')).toBe(true);
      expect(b3.classList.contains('is-ugram-collapsed-expanded')).toBe(true);
      expect(b2.classList.contains('is-ugram-deleted-grouped-hidden')).toBe(false);
      expect(b3.classList.contains('is-ugram-deleted-grouped-hidden')).toBe(false);
      expect(g2.classList.contains('is-ugram-deleted-group-hidden')).toBe(false);
      expect(g3.classList.contains('is-ugram-deleted-group-hidden')).toBe(false);
      expect(leaderBar.querySelector('.ugram-collapsed-bar__toggle-text')?.textContent).toBe('Hide');

      // Re-sync while expanded preserves expanded state
      syncGroupedDeletedBubbles(dateGroup);
      expect(b2.classList.contains('is-ugram-deleted-grouped-hidden')).toBe(false);
      expect(b3.classList.contains('is-ugram-collapsed-expanded')).toBe(true);

      // Click bar again to collapse all 3 back
      leaderBar.click();

      expect(b1.classList.contains('is-ugram-collapsed-expanded')).toBe(false);
      expect(b2.classList.contains('is-ugram-collapsed-expanded')).toBe(false);
      expect(b3.classList.contains('is-ugram-collapsed-expanded')).toBe(false);
      expect(b2.classList.contains('is-ugram-deleted-grouped-hidden')).toBe(true);
      expect(b3.classList.contains('is-ugram-deleted-grouped-hidden')).toBe(true);
      expect(g1.classList.contains('is-ugram-deleted-group-hidden')).toBe(false);
      expect(g2.classList.contains('is-ugram-deleted-group-hidden')).toBe(true);
      expect(g3.classList.contains('is-ugram-deleted-group-hidden')).toBe(true);
      expect(leaderBar.querySelector('.ugram-collapsed-bar__toggle-text')?.textContent).toBe('Show');
    } finally {
      dateGroup.remove();
    }
  });

  test('does not merge consecutive deleted bubbles from different senders', () => {
    const dateGroup = document.createElement('div');
    dateGroup.className = 'bubbles-date-group';
    const peerId = -100999;

    const makeDeletedGroup = (mid, fromId, text) => {
      const group = document.createElement('div');
      group.className = 'bubbles-group';
      const {bubble} = createBubbleFixture({text, peerId, mid});
      applyUgramHistoryBadge(bubble, bubble.timeSpan, {edits: 0, deletions: 1}, {
        message: {_: 'message', peerId, mid, fromId, message: text}
      });
      group.append(bubble);
      dateGroup.append(group);
      return {group, bubble};
    };

    const a = makeDeletedGroup(201, 1111, 'From Alice');
    const b = makeDeletedGroup(202, 2222, 'From Bob');
    const c = makeDeletedGroup(203, 1111, 'From Alice again');

    document.body.append(dateGroup);
    try {
      syncGroupedDeletedBubbles(dateGroup);

      for(const item of [a, b, c]) {
        expect(item.bubble.classList.contains('is-ugram-deleted-grouped-hidden')).toBe(false);
        expect(item.group.classList.contains('is-ugram-deleted-group-hidden')).toBe(false);
        expect(item.bubble.dataset.ugramDeletedRunCount).toBeUndefined();
        expect(item.bubble.querySelector('.ugram-collapsed-bar__label')?.textContent).toBe('Deleted message');
      }
    } finally {
      dateGroup.remove();
    }
  });

  test('clicking permanent Clear calls clearMessageDeletions(peerId, mids) and removes bubbles & empty groups from DOM', async() => {
    const clearMessageDeletions = vi.fn().mockResolvedValue(3);
    const prevManagers = rootScope.managers;
    rootScope.managers = ((__m) => { mockBackend({history: {...__m.appUgramManager}}); return __m; })({...prevManagers, appUgramManager: {clearMessageDeletions}});

    const chatInner = document.createElement('div');
    chatInner.className = 'bubbles-inner';
    const dateGroup = document.createElement('div');
    dateGroup.className = 'bubbles-date-group';
    const dateBubble = document.createElement('div');
    dateBubble.className = 'bubble service is-date';
    dateGroup.append(dateBubble);
    chatInner.append(dateGroup);

    const peerId = -100555;
    const senderId = 1444699326;
    const bubbles = [];

    for(let i = 0; i < 3; ++i) {
      const group = document.createElement('div');
      group.className = 'bubbles-group';
      const {bubble} = createBubbleFixture({text: `Gone ${i + 1}`, peerId, mid: 301 + i});
      applyUgramHistoryBadge(bubble, bubble.timeSpan, {edits: 0, deletions: 1}, {
        message: {_: 'message', peerId, mid: 301 + i, fromId: senderId, message: `Gone ${i + 1}`}
      });
      group.append(bubble);
      dateGroup.append(group);
      bubbles.push(bubble);
    }

    document.body.append(chatInner);
    try {
      syncGroupedDeletedBubbles(chatInner);

      const clearBtn = bubbles[0].querySelector('.ugram-collapsed-bar__clear');
      expect(clearBtn).not.toBeNull();
      expect(clearBtn.dataset.ugramClearDeleted).toBe('1');
      expect(clearBtn.title).toBe('Permanently clear deleted message(s)');

      clearBtn.click();
      // Should NOT expand on Clear click
      expect(bubbles[0].classList.contains('is-ugram-collapsed-expanded')).toBe(false);

      await Promise.resolve();
      await Promise.resolve();

      expect(clearMessageDeletions).toHaveBeenCalledTimes(1);
      expect(clearMessageDeletions).toHaveBeenCalledWith(peerId, [301, 302, 303]);
      expect(chatInner.querySelectorAll('.bubble:not(.is-date)')).toHaveLength(0);
      expect(chatInner.querySelectorAll('.bubbles-group')).toHaveLength(0);
      expect(chatInner.querySelectorAll('.bubbles-date-group')).toHaveLength(0);
    } finally {
      rootScope.managers = prevManagers;
      chatInner.remove();
    }
  });

  test('AppUgramManager.clearMessageDeletions removes matching vault records, indexes, and appMessagesManager entries', async() => {
    const store = new Map();
    const deletedFromStorage = [];
    const historySet = new Set([10, 11, 12]);
    const dispatched = [];

    const manager = new AppUgramManager();
    manager.vault = {
      get: vi.fn(async(id) => store.get(id)),
      getAll: vi.fn(async() => Object.fromEntries(store.entries())),
      set: vi.fn(async(id, val) => { store.set(id, val); }),
      delete: vi.fn(async(id) => { store.delete(id); }),
      clear: vi.fn(async() => { store.clear(); })
    };
    manager.rootScope = {
      dispatchEvent: vi.fn((event, payload) => dispatched.push({event, payload}))
    };
    manager.appMessagesManager = {
      getHistoryMessagesStorage: vi.fn(() => ({key: 'peer_77'})),
      deleteMessageFromStorage: vi.fn((_storage, mid) => deletedFromStorage.push(mid)),
      getHistoryStorage: vi.fn(() => ({history: historySet})),
      threadsStorage: {}
    };

    manager.setSettings({history: {keepDeletedMessages: true, keepEditHistory: true}});
    await manager.recordMessageDeletions(77, [
      {mid: 10, message: {_: 'message', id: 10, mid: 10, peerId: 77, message: 'first'}},
      {mid: 11, message: {_: 'message', id: 11, mid: 11, peerId: 77, message: 'second'}},
      {mid: 12, message: {_: 'message', id: 12, mid: 12, peerId: 77, message: 'third'}}
    ]);
    await manager.recordMessageEdit(77, 10, {_: 'message', message: 'a'}, {_: 'message', message: 'b'});

    const clearedCount = await manager.clearMessageDeletions(77, [10, 11]);
    expect(clearedCount).toBe(2);

    // Mid 10 edit record survives; mid 10 & 11 deletion records are gone; mid 12 deletion survives
    const remainingPreserved = await manager.getPreservedMessages(77);
    expect(remainingPreserved.map((m) => m.mid)).toEqual([12]);
    const summary10 = await manager.getMessageHistorySummary(77, 10);
    expect(summary10).toEqual({edits: 1, deletions: 0});
    const summary11 = await manager.getMessageHistorySummary(77, 11);
    expect(summary11).toEqual({edits: 0, deletions: 0});

    expect(deletedFromStorage).toEqual([10, 11]);
    expect(historySet.has(10)).toBe(false);
    expect(historySet.has(11)).toBe(false);
    expect(historySet.has(12)).toBe(true);
    expect(dispatched.some((d) => d.event === 'ugram_history_updated' && d.payload?.peerId === 77)).toBe(true);
  });

  test('_chatBubble.scss stays 100% compliant with --ds-* design tokens', () => {
    const scssPath = path.resolve(process.cwd(), 'src/scss/partials/_chatBubble.scss');
    const scss = fs.readFileSync(scssPath, 'utf8');
    const report = processCssSegment(scss, {fix: false});

    expect(report.violations).toEqual([]);
  });
});
