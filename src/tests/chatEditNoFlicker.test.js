import {describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  if(typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    });
  }
});

import {canPatchBubbleTextInPlace, tryPatchMessageBubbleInPlace} from '@components/chat/bubbles/inPlaceEdit';
import {BubblesMediaAndLookupMixin} from '@components/chat/bubbles/mediaAndLookup';

vi.mock('@components/chat/messageRender', () => ({
  MessageRender: {
    setTime: vi.fn(({message}) => {
      const span = document.createElement('span');
      span.className = 'time';
      span.textContent = message.edit_date ? 'edited 20:08' : '20:08';
      return span;
    })
  }
}));

vi.mock('@components/chat/ugramHistory', () => ({
  applyScheduledBubbleCollapse: vi.fn(),
  clearCollapsedBubbleBar: vi.fn(),
  ensureCollapsedBubbleBar: vi.fn(),
  decorateUgramHistoryBadge: vi.fn(),
  decorateUgramShadowHide: vi.fn()
}));

vi.mock('@components/chat/bubbleParts/replyMarkupLayout', () => ({
  createInlineReplyMarkup: vi.fn(({rows}) => {
    const div = document.createElement('div');
    div.className = 'reply-markup';
    const row = document.createElement('div');
    row.className = 'reply-markup-row';
    row.textContent = rows.map((r) => r.buttons.map((b) => b.text).join(',')).join('|');
    div.append(row);
    return div;
  })
}));

describe('chat message edit flicker prevention', () => {
  function createMockBubble(message) {
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    const contentWrapper = document.createElement('div');
    contentWrapper.className = 'bubble-content-wrapper';
    const bubbleContent = document.createElement('div');
    bubbleContent.className = 'bubble-content';
    const replyEl = document.createElement('div');
    replyEl.className = 'reply';
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message';
    const translatable = document.createElement('span');
    translatable.className = 'translatable-message';
    translatable.textContent = message.message;
    translatable.updateMessage = vi.fn((next) => {
      translatable.textContent = next.message;
    });
    const timeSpan = document.createElement('span');
    timeSpan.className = 'time';
    const timeInner = document.createElement('div');
    timeInner.className = 'time-inner';
    timeInner.textContent = '06:23';
    timeSpan.append(timeInner);
    messageDiv.append(translatable, timeSpan);
    bubbleContent.append(replyEl, messageDiv);
    contentWrapper.append(bubbleContent);
    bubble.append(contentWrapper);
    bubble.timeSpan = timeSpan;
    bubble._ugramMessage = message;

    const middleware = () => true;
    const context = {
      bubble,
      bubbleContainer: bubbleContent,
      contentWrapper,
      messageDiv,
      message,
      needToSetHTML: true,
      bigEmojis: 0,
      isMessageEmpty: false,
      isStandaloneMedia: false,
      hasOriginalMessage: false,
      isOut: false,
      translatableElement: translatable,
      middleware
    };

    const bubbles = {
      chat: {type: 'chat', appImManager: {customEmojiSize: {width: 20, height: 20}}, animationGroup: 'chat'},
      managers: {},
      lazyLoadQueue: {},
      contexts: new Map([[bubble, context]]),
      bubbleGroups: {changeBubbleMessage: vi.fn()}
    };

    return {bubble, replyEl, translatable, timeSpan, timeInner, bubbles, context};
  }

  it('patches bot progress text edits in place without touching reply DOM or replacing timeSpan', () => {
    const initial = {
      _: 'message',
      mid: 42,
      peerId: 100,
      fromId: 100,
      date: 1700000000,
      message: 'dubbing: separating voice',
      edit_date: 1700000010,
      pFlags: {},
      reply_to: {_: 'messageReplyHeader', reply_to_msg_id: 41},
      reply_markup: {_: 'replyInlineMarkup', rows: [{buttons: [{text: 'Cancel'}]}]}
    };
    const next = {
      ...initial,
      message: 'dubbing: 45%',
      edit_date: 1700000015
    };
    const {bubble, replyEl, translatable, timeSpan, timeInner, bubbles} = createMockBubble(initial);
    const patched = tryPatchMessageBubbleInPlace({bubbles, bubble, message: next});

    expect(patched).toBe(true);
    expect(translatable.updateMessage).toHaveBeenCalledWith(next);
    expect(translatable.textContent).toBe('dubbing: 45%');
    expect(bubble.querySelector('.reply')).toBe(replyEl);
    expect(bubble.timeSpan).toBe(timeSpan);
    expect(timeInner.title).toContain('Edited:');
    expect(bubble._ugramMessage).toBe(next);
    expect(bubbles.bubbleGroups.changeBubbleMessage).toHaveBeenCalledWith(bubble, next);
  });

  it('patches first edit in place without replacing timeSpan or stripping sending-status and replies', () => {
    const initial = {
      _: 'message',
      mid: 43,
      peerId: 100,
      fromId: 100,
      date: 1700000000,
      message: 'Initial text',
      pFlags: {}
    };
    const next = {
      ...initial,
      message: 'Edited text',
      edit_date: 1700000015
    };
    const {bubble, timeSpan, timeInner, bubbles} = createMockBubble(initial);
    const outerStatus = document.createElement('span');
    outerStatus.className = 'time-sending-status';
    const outerReplies = document.createElement('span');
    outerReplies.className = 'time-replies';
    timeSpan.prepend(outerReplies, outerStatus);
    const innerStatus = document.createElement('span');
    innerStatus.className = 'time-sending-status';
    const innerReplies = document.createElement('span');
    innerReplies.className = 'time-replies';
    timeInner.prepend(innerReplies, innerStatus);

    const patched = tryPatchMessageBubbleInPlace({bubbles, bubble, message: next});

    expect(patched).toBe(true);
    expect(bubble.timeSpan).toBe(timeSpan);
    expect(timeSpan.querySelector(':scope > .time-edited')).not.toBeNull();
    expect(timeInner.querySelector(':scope > .time-edited')).not.toBeNull();
    expect(timeSpan.querySelector(':scope > .time-sending-status')).toBe(outerStatus);
    expect(timeSpan.querySelector(':scope > .time-replies')).toBe(outerReplies);
    expect(timeInner.querySelector(':scope > .time-sending-status')).toBe(innerStatus);
    expect(timeInner.querySelector(':scope > .time-replies')).toBe(innerReplies);
  });

  it('preserves sending-status and replies and updates all timeAppenders when timeSpan must be replaced', () => {
    const initial = {
      _: 'message',
      mid: 44,
      peerId: 100,
      fromId: 100,
      date: 1700000000,
      views: 10,
      message: 'Channel post',
      pFlags: {}
    };
    const next = {
      ...initial,
      views: 11,
      message: 'Channel post edited',
      edit_date: 1700000020
    };
    const {bubble, timeSpan, bubbles, context} = createMockBubble(initial);
    const outerStatus = document.createElement('span');
    outerStatus.className = 'time-sending-status';
    timeSpan.prepend(outerStatus);
    const otherHost = document.createElement('div');
    bubble.timeAppenders = [
      {element: context.messageDiv, callback: () => context.messageDiv.append(timeSpan)},
      {element: otherHost, callback: () => otherHost.append(timeSpan)}
    ];

    const patched = tryPatchMessageBubbleInPlace({bubbles, bubble, message: next});

    expect(patched).toBe(true);
    expect(bubble.timeSpan).not.toBe(timeSpan);
    expect(bubble.timeSpan.querySelector(':scope > .time-sending-status')).toBe(outerStatus);
    bubble.timeAppenders[1].callback();
    expect(otherHost.contains(bubble.timeSpan)).toBe(true);
    expect(otherHost.contains(timeSpan)).toBe(false);
  });

  it('patches changed inline reply markup in place without rebuilding the bubble', () => {
    const initial = {
      _: 'message',
      mid: 42,
      peerId: 100,
      fromId: 100,
      message: 'Working...',
      pFlags: {},
      reply_markup: {_: 'replyInlineMarkup', rows: [{buttons: [{text: 'Cancel'}]}]}
    };
    const next = {
      ...initial,
      message: 'Done!',
      reply_markup: {_: 'replyInlineMarkup', rows: [{buttons: [{text: 'Download'}]}]}
    };
    const {bubble, bubbles} = createMockBubble(initial);
    const patched = tryPatchMessageBubbleInPlace({bubbles, bubble, message: next});
    expect(patched).toBe(true);
    expect(bubble.querySelector('.reply-markup')?.textContent).toBe('Download');
  });

  it('falls back to full render when media or reply_to changes structurally', () => {
    const initial = {
      _: 'message',
      mid: 42,
      peerId: 100,
      fromId: 100,
      message: 'Processing...',
      pFlags: {}
    };
    const withMedia = {
      ...initial,
      media: {_: 'messageMediaPhoto', photo: {id: '1'}}
    };
    const {bubble, bubbles} = createMockBubble(initial);
    expect(canPatchBubbleTextInPlace(bubbles, bubble, withMedia)).toBe(false);
    expect(tryPatchMessageBubbleInPlace({bubbles, bubble, message: withMedia})).toBe(false);
  });

  it('safeRenderMessage keeps oldBubble middleware intact during async render and coalesces overlapping edits', async() => {
    const oldDestroy = vi.fn();
    const oldBubble = document.createElement('div');
    oldBubble.middlewareHelper = {destroy: oldDestroy};

    const resolvers = [];
    const renderedMessages = [];
    const instance = {
      ...BubblesMediaAndLookupMixin,
      chat: {peerId: 100, isBotforum: false},
      bubbles: {'100_42': oldBubble},
      renderingMessages: new Set(),
      pendingRenderMessages: new Map(),
      skippedMids: new Set(),
      bubblesToEject: new Set(),
      bubblesToReplace: new Map(),
      log: {error: vi.fn()},
      makeFullMid: (msg) => `${msg.peerId}_${msg.mid}`,
      getBubble: function(fullMid) { return this.bubbles[fullMid]; },
      getMiddleware: () => {
        const fn = () => true;
        fn.onClean = () => {};
        return fn;
      },
      renderMessagesQueue: vi.fn(),
      renderMessage: vi.fn(({message, bubble}) => {
        renderedMessages.push(message.message);
        return new Promise((resolve) => {
          resolvers.push(() => resolve({bubble, message, promises: []}));
        });
      })
    };

    const msg1 = {_: 'message', peerId: 100, mid: 42, date: 1000, message: 'step 1'};
    const msg2 = {_: 'message', peerId: 100, mid: 42, date: 1000, message: 'step 2'};
    const msg3 = {_: 'message', peerId: 100, mid: 42, date: 1000, message: 'step 3'};

    const p1 = instance.safeRenderMessage({message: msg1, bubble: oldBubble, reverse: false});
    // Old bubble MUST NOT be destroyed or queued for early ejection while msg1 renders!
    expect(oldDestroy).not.toHaveBeenCalled();
    expect(instance.bubblesToEject.size).toBe(0);

    // Rapid overlapping edits while msg1 is in flight must coalesce to latest (msg3)
    await instance.safeRenderMessage({message: msg2, bubble: oldBubble, reverse: false});
    await instance.safeRenderMessage({message: msg3, bubble: oldBubble, reverse: false});
    expect(instance.pendingRenderMessages.get('100_42')?.message).toBe(msg3);

    // Finish msg1 -> automatically starts msg3 (skipping stale msg2)
    resolvers.shift()();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(renderedMessages).toEqual(['step 1', 'step 3']);

    // Finish msg3
    resolvers.shift()();
    await p1;
    expect(oldDestroy).not.toHaveBeenCalled();
  });
});
