import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it, vi} from 'vitest';

const mediaViewerOpenCalls = [];

vi.mock('@environment/standalone', () => ({
  default: false
}));
vi.mock('@components/stories/viewer', () => ({
  createStoriesViewerWithPeer: vi.fn()
}));
vi.mock('@components/popups/stickers', () => ({
  default: vi.fn()
}));
vi.mock('@components/popups/webPageVideo', () => ({
  playWebPageVideo: vi.fn()
}));
vi.mock('@components/wrappers/messageActionTextNewUnsafe', () => ({
  wrapTopicIcon: vi.fn()
}));
vi.mock('@components/chat/ugramHistory', () => ({
  clearCollapsedBubbleBar: vi.fn(),
  ensureCollapsedBubbleBar: vi.fn()
}));
vi.mock('@components/mediaViewer', () => ({
  default: class FakeAppMediaViewer {
    constructor(searchContext, sponsored, local) {
      this.searchContext = searchContext;
      this.sponsored = sponsored;
      this.local = local;
    }
    setSearchContext(ctx) {
      this.searchContext = ctx;
      return this;
    }
    openMedia(args) {
      mediaViewerOpenCalls.push({
        local: this.local,
        searchContext: this.searchContext,
        args
      });
      return Promise.resolve();
    }
    static isMediaCompatibleForDocumentViewer() {
      return true;
    }
  }
}));

import {BubblesMediaAndLookupMixin} from '@components/chat/bubbles/mediaAndLookup';
import {ChatType} from '@components/chat/chatType';

describe('Deleted content interaction & hover-vs-selection preservation', () => {
  it('opens preserved deleted photo in local AppMediaViewer when message is no longer in chat storage', () => {
    mediaViewerOpenCalls.length = 0;
    const bubble = document.createElement('div');
    bubble.className = 'bubble is-ugram-deleted';
    bubble.dataset.peerId = '-1456992865';
    bubble.dataset.mid = '4295845999';
    const att = document.createElement('div');
    att.className = 'attachment';
    const img = document.createElement('img');
    att.append(img);
    bubble.append(att);

    const deletedMessage = {
      _: 'message',
      id: 4295845999,
      mid: 4295845999,
      peerId: -1456992865,
      date: 1798558000,
      pFlags: {},
      media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: '12345'}}
    };
    bubble._ugramMessage = deletedMessage;

    const bubblesCtx = {
      peerId: -1456992865,
      chat: {
        type: ChatType.Chat,
        threadId: undefined,
        monoforumThreadId: undefined,
        isSensitive: false,
        getMessage: vi.fn(() => undefined)
      },
      skippedMids: new Set(),
      getBubble: vi.fn(() => bubble),
      getRenderedHistory: vi.fn(() => []),
      log: Object.assign(vi.fn(), {warn: vi.fn()}),
      resolveBubbleMessage: BubblesMediaAndLookupMixin.resolveBubbleMessage,
      checkTargetForMediaViewer: BubblesMediaAndLookupMixin.checkTargetForMediaViewer
    };

    const handled = bubblesCtx.checkTargetForMediaViewer(img, {
      preventDefault: vi.fn(),
      stopPropagation: vi.fn()
    });

    expect(handled).toBe(true);
    expect(mediaViewerOpenCalls).toHaveLength(1);
    expect(mediaViewerOpenCalls[0].local).toBe(true);
    expect(mediaViewerOpenCalls[0].searchContext.useSearch).toBe(false);
    expect(mediaViewerOpenCalls[0].args.message).toBe(deletedMessage);
  });

  it('guards generic hover rules so hover never overrides active/selected chat or row styling', () => {
    const chatlistScss = readFileSync(resolve('src/scss/partials/_chatlist.scss'), 'utf8');
    const mediaScss = readFileSync(resolve('src/scss/base/_media.scss'), 'utf8');
    const rowScss = readFileSync(resolve('src/scss/partials/_row.scss'), 'utf8');
    const pickUserVue = readFileSync(resolve('src/components/popups/PickUserPopup.vue'), 'utf8');

    expect(chatlistScss).toContain('background: var(--background) !important;');
    expect(chatlistScss).toContain('html.no-touch &:not(.active):hover');
    expect(chatlistScss).toContain('--background: var(--ds-hover-chat-active);');
    expect(mediaScss).toContain(".hover-effect:not(.active):not(.is-selected):not([aria-selected='true'])");
    expect(rowScss).toContain("html.no-touch &:not(.active):not(.is-selected):not([aria-selected='true']):active");
    expect(pickUserVue).toContain("&:not([aria-selected='true']):hover");
  });
});
