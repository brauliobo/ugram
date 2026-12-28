import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  if(typeof window !== 'undefined' && !window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    });
  }
});

vi.mock('@components/sidebarLeft', () => ({
  LEFT_COLUMN_ACTIVE_CLASSNAME: 'is-left-column-shown',
  default: {
    isCollapsed: () => false,
    sidebarEl: document.createElement('div')
  }
}));

vi.mock('@components/sidebarRight', () => ({
  RIGHT_COLUMN_ACTIVE_CLASSNAME: 'is-right-column-shown',
  default: {
    getTab: () => undefined,
    replaceSharedMediaTab: vi.fn(),
    sidebarEl: document.createElement('div')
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

import ChatBubbles from '@components/chat/bubbles';
import {ChatType} from '@components/chat/chatType';
import {AppImManager} from '@lib/appImManager';
import {SliceEnd} from '@helpers/slicedArray';

function createBubblesHarness({
  cached = false,
  historyIds = [103, 102, 101],
  topSlice = null,
  setPeerPromise = null
} = {}) {
  const bubbles = Object.create(ChatBubbles.prototype);
  const container = document.createElement('div');
  const chatInner = document.createElement('div');
  chatInner.className = 'bubbles-inner';
  container.append(chatInner);

  const bubbleMap = {};
  for(const mid of historyIds) {
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    const wrapper = document.createElement('div');
    wrapper.className = 'bubble-content-wrapper';
    bubble.append(wrapper);
    chatInner.append(bubble);
    bubbleMap[`100_${mid}`] = bubble;
  }

  const sliceObj = topSlice || {
    isEnd: () => false,
    slice: () => []
  };

  bubbles.isFirstLoad = true;
  bubbles.setPeerCached = cached;
  bubbles.container = container;
  bubbles.chatInner = chatInner;
  bubbles.bubbles = bubbleMap;
  bubbles.skippedMids = new Set();
  bubbles.messagesQueueOnRenderAdditional = null;
  bubbles.onAnimateLadder = undefined;
  bubbles.resolveLadderAnimation = undefined;
  bubbles.attachPlaceholderOnRender = undefined;
  bubbles.updatePlaceholderPosition = undefined;
  bubbles.emptyPlaceholderBubble = undefined;
  bubbles.log = Object.assign(vi.fn(), {
    error: vi.fn(),
    warn: vi.fn(),
    bindPrefix: vi.fn(() => Object.assign(vi.fn(), {warn: vi.fn(), error: vi.fn()}))
  });
  bubbles.scrollable = {
    loadedAll: {top: false, bottom: false},
    onScroll: vi.fn()
  };
  bubbles.chat = {
    type: ChatType.Chat,
    peerId: 100,
    isBroadcast: false,
    isBot: false,
    isRestricted: false,
    isMonoforum: false,
    isAnyGroup: false,
    isBotforum: false,
    isForum: false,
    threadId: 0,
    peer: {pFlags: {}},
    setPeerPromise,
    canSend: vi.fn(() => Promise.resolve(false)),
    getMessage: vi.fn(() => ({_: 'message', mid: historyIds[0], peerId: 100})),
    getHistoryStorage: vi.fn(() => ({
      history: {
        slice: sliceObj,
        sliceMe: () => null
      }
    }))
  };
  bubbles.getMiddleware = vi.fn(() => {
    const mw = () => true;
    mw.onClean = vi.fn();
    return mw;
  });
  bubbles.getRenderedHistory = vi.fn(() => []);
  bubbles.getBubble = vi.fn((fullMid) => bubbleMap[fullMid]);
  bubbles.requestHistory = vi.fn(() => Promise.resolve({
    cached,
    result: Promise.resolve({history: historyIds.slice()})
  }));
  bubbles.performHistoryResult = vi.fn(() => Promise.resolve());
  bubbles.loadMoreHistory = vi.fn();
  bubbles.shouldShowBotforumNewTopic = vi.fn(() => false);
  bubbles.renderEmptyPlaceholder = vi.fn(() => Promise.resolve());

  return {bubbles, container, chatInner, bubbleMap};
}

describe('Chat open animation consistency (cold vs cached/warm)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('never schedules ladder animation on cold (first) or cached getHistory opens and preserves background loadMoreHistory', async() => {
    vi.useFakeTimers();

    const cold = createBubblesHarness({cached: false, historyIds: [20, 19, 18]});
    const coldLadderSpy = vi.spyOn(cold.bubbles, 'animateAsLadder');
    const coldRes = await cold.bubbles.getHistory1('0_0', true, false, undefined, false);
    await coldRes.promise;
    await coldRes.waitPromise;

    expect(coldRes.cached).toBe(false);
    expect(cold.bubbles.messagesQueueOnRenderAdditional).toBeUndefined();
    expect(coldLadderSpy).not.toHaveBeenCalled();
    expect(cold.chatInner.classList.contains('zoom-fading')).toBe(false);
    expect(cold.chatInner.querySelector('.zoom-fade, .can-zoom-fade')).toBeNull();

    // Background preload via getHistory1 waitPromise.then must still fire
    await vi.advanceTimersByTimeAsync(10);
    expect(cold.bubbles.loadMoreHistory).toHaveBeenCalledWith(true, true);

    const warm = createBubblesHarness({cached: true, historyIds: [20, 19, 18]});
    const warmLadderSpy = vi.spyOn(warm.bubbles, 'animateAsLadder');
    const warmRes = await warm.bubbles.getHistory1('0_0', true, false, undefined, false);
    await warmRes.promise;
    await warmRes.waitPromise;

    expect(warmRes.cached).toBe(true);
    expect(warm.bubbles.messagesQueueOnRenderAdditional).toBeUndefined();
    expect(warmLadderSpy).not.toHaveBeenCalled();
    expect(warm.chatInner.classList.contains('zoom-fading')).toBe(false);
    expect(warm.chatInner.querySelector('.zoom-fade, .can-zoom-fade')).toBeNull();

    await vi.advanceTimersByTimeAsync(10);
    expect(warm.bubbles.loadMoreHistory).toHaveBeenCalledWith(true, true);
  });

  it('never schedules ladder animation on cold isAdditionRender opens (1 cached top message + network history)', async() => {
    vi.useFakeTimers();

    const topSlice = {
      isEnd: (side) => side === SliceEnd.Bottom,
      slice: () => [50]
    };
    const cold = createBubblesHarness({
      cached: false,
      historyIds: [49, 48, 47],
      topSlice
    });
    const ladderSpy = vi.spyOn(cold.bubbles, 'animateAsLadder');

    const res = await cold.bubbles.getHistory1('100_50', true, false, '100_50', false);
    await res.promise;
    await res.waitPromise;

    expect(cold.bubbles.messagesQueueOnRenderAdditional).toBeUndefined();
    expect(ladderSpy).not.toHaveBeenCalled();
    expect(cold.bubbles.performHistoryResult).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(10);
    expect(cold.bubbles.loadMoreHistory).toHaveBeenCalledWith(true, true);
  });

  it('animateAsLadder is a no-op that never adds zoom-fade classes or inline transition-delay', async() => {
    const {bubbles, chatInner, bubbleMap} = createBubblesHarness({cached: false, historyIds: [3, 2, 1]});
    bubbles.getRenderedHistory = vi.fn(() => ['100_3', '100_2', '100_1']);
    bubbles.onAnimateLadder = vi.fn();
    bubbles.resolveLadderAnimation = vi.fn();

    await bubbles.animateAsLadder('100_3', [], false, 0, '0_0');

    expect(bubbles.onAnimateLadder).toBeUndefined();
    expect(bubbles.resolveLadderAnimation).toBeUndefined();
    expect(chatInner.classList.contains('zoom-fading')).toBe(false);
    for(const bubble of Object.values(bubbleMap)) {
      const wrapper = bubble.lastElementChild;
      expect(wrapper.classList.contains('zoom-fade')).toBe(false);
      expect(wrapper.classList.contains('can-zoom-fade')).toBe(false);
      expect(wrapper.style.transitionDelay).toBe('');
    }
  });

  it('renders empty chat placeholder identically without animation on both cold and cached setPeer opens', async() => {
    for(const cached of [false, true]) {
      let resolveSetPeer;
      const setPeerPromise = new Promise((resolve) => {
        resolveSetPeer = resolve;
      });
      const {bubbles, container} = createBubblesHarness({cached, historyIds: [], setPeerPromise});
      const ladderSpy = vi.spyOn(bubbles, 'animateAsLadder');

      const bubble = document.createElement('div');
      bubble.className = 'bubble';
      const contentWrapper = document.createElement('div');
      contentWrapper.className = 'bubble-content-wrapper';
      bubble.append(contentWrapper);
      bubble.middlewareHelper = {
        get: () => () => true,
        onDestroy: vi.fn()
      };

      const message = {_: 'messageService', id: 0, mid: 0, peerId: 100, pFlags: {local: true}};
      bubbles.makeFullMid = vi.fn(() => '100_0');
      bubbles.getBubble = vi.fn(() => bubble);
      bubbles.safeRenderMessage = vi.fn(async({processResult}) => {
        return await processResult(Promise.resolve({bubble, message}), bubble);
      });

      await bubbles.processLocalMessageRender(message);

      expect(ladderSpy).not.toHaveBeenCalled();
      expect(bubbles.onAnimateLadder).toBeUndefined();
      expect(contentWrapper.classList.contains('no-transition')).toBe(true);
      expect(typeof bubbles.attachPlaceholderOnRender).toBe('function');

      bubbles.attachPlaceholderOnRender();
      expect(bubble.parentElement).toBe(container);

      resolveSetPeer();
      await Promise.resolve();
      await Promise.resolve();
      expect(contentWrapper.classList.contains('no-transition')).toBe(false);
    }
  });

  it('attaches post-open local placeholder immediately via updatePlaceholderPosition without leaving no-transition stuck', async() => {
    const {bubbles, container} = createBubblesHarness({cached: false, historyIds: [], setPeerPromise: null});
    const ladderSpy = vi.spyOn(bubbles, 'animateAsLadder');

    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    const contentWrapper = document.createElement('div');
    contentWrapper.className = 'bubble-content-wrapper';
    bubble.append(contentWrapper);
    bubble.middlewareHelper = {
      get: () => () => true,
      onDestroy: vi.fn()
    };

    const message = {_: 'messageService', id: 0, mid: 0, peerId: 100, pFlags: {local: true}};
    bubbles.makeFullMid = vi.fn(() => '100_0');
    bubbles.getBubble = vi.fn(() => bubble);
    bubbles.safeRenderMessage = vi.fn(async({processResult}) => {
      return await processResult(Promise.resolve({bubble, message}), bubble);
    });

    await bubbles.processLocalMessageRender(message, true);

    expect(ladderSpy).not.toHaveBeenCalled();
    expect(bubbles.onAnimateLadder).toBeUndefined();
    expect(contentWrapper.classList.contains('no-transition')).toBe(false);
    expect(typeof bubbles.updatePlaceholderPosition).toBe('function');

    bubbles.updatePlaceholderPosition();
    expect(bubble.parentElement).toBe(container);
  });

  it('AppImManager.chatsSelectTab suppresses transition on warm swaps even when prevTab is initially unset', () => {
    const manager = Object.create(AppImManager.prototype);
    manager.prevTab = undefined;
    const tab = document.createElement('div');
    tab.className = 'chat tabs-tab';

    manager.chatsSelectTab({container: tab}, false, true);

    expect(tab.classList.contains('active')).toBe(true);
    expect(manager.prevTab).toBe(tab);
  });
});
