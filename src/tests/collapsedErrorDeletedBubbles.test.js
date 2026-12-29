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
import {
  applyScheduledBubbleCollapse,
  applyUgramHistoryBadge,
  clearCollapsedBubbleBar,
  ensureCollapsedBubbleBar,
  markBubbleUgramDeleted
} from '@components/chat/ugramHistory';
import {processCssSegment} from '../../scripts/check-design-tokens.mjs';

function createBubbleFixture({text = '', extraClasses = [], withTime = true} = {}) {
  const bubble = document.createElement('div');
  bubble.classList.add('bubble', 'is-out', ...extraClasses);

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
    expect(bar.tagName).toBe('BUTTON');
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
    expect(bar.querySelector('.ugram-collapsed-bar__label')?.textContent).toBe('Scheduled · Dec 28, 22:30');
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

    // Re-running ensureCollapsedBubbleBar while expanded keeps it expanded
    ensureCollapsedBubbleBar(bubble, 'error', 'Updated preview');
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

  test('_chatBubble.scss stays 100% compliant with --ds-* design tokens', () => {
    const scssPath = path.resolve(process.cwd(), 'src/scss/partials/_chatBubble.scss');
    const scss = fs.readFileSync(scssPath, 'utf8');
    const report = processCssSegment(scss, {fix: false});

    expect(report.violations).toEqual([]);
  });
});
