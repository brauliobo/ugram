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

const {mockDialogs, mockGetHeavyAnimationPromise} = vi.hoisted(() => ({
  mockDialogs: new Map(),
  mockGetHeavyAnimationPromise: vi.fn(() => Promise.resolve())
}));

vi.mock('@stores/dialogs', () => ({
  getDialog: (peerId) => mockDialogs.get(peerId)
}));

vi.mock('@hooks/useHeavyAnimationCheck', () => ({
  default: vi.fn(() => () => {}),
  getHeavyAnimationPromise: (...args) => mockGetHeavyAnimationPromise(...args),
  dispatchHeavyAnimationEvent: (promise) => promise,
  interruptHeavyAnimation: vi.fn()
}));

import ChatBubbles from '@components/chat/bubbles';
import {ChatType} from '@components/chat/chatType';
import ListenerSetter from '@helpers/listenerSetter';
import rootScope from '@lib/rootScope';
import {SliceEnd} from '@helpers/slicedArray';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createMockScrollable({scrollSize = 2000, clientSize = 600, scrollPosition = 1400, loadedBottom = true} = {}) {
  const container = document.createElement('div');
  const state = {
    scrollSize,
    clientSize,
    scrollPosition: Math.min(scrollPosition, Math.max(0, scrollSize - clientSize))
  };

  const scrollable = {
    container,
    loadedAll: {top: false, bottom: loadedBottom},
    lastScrollPosition: state.scrollPosition,
    lastScrollDirection: 0,
    get scrollSize() {
      return state.scrollSize;
    },
    set scrollSize(value) {
      state.scrollSize = value;
    },
    get clientSize() {
      return state.clientSize;
    },
    set clientSize(value) {
      state.clientSize = value;
    },
    get offsetSize() {
      return state.clientSize;
    },
    get scrollPosition() {
      return state.scrollPosition;
    },
    set scrollPosition(value) {
      const max = Math.max(0, state.scrollSize - state.clientSize);
      state.scrollPosition = Math.max(0, Math.min(value, max));
    },
    getDistanceToEnd() {
      return state.scrollSize - Math.round(state.scrollPosition + state.clientSize);
    },
    get isScrolledToEnd() {
      return this.getDistanceToEnd() <= 1;
    },
    setScrollPositionSilently: vi.fn(function(value) {
      this.lastScrollPosition = value;
      this.scrollPosition = value;
    }),
    updateThumb: vi.fn(),
    onScroll: vi.fn(function() {
      const pos = this.scrollPosition;
      this.lastScrollDirection = this.lastScrollPosition === pos ? 0 : (this.lastScrollPosition < pos ? 1 : -1);
      this.lastScrollPosition = pos;
    }),
    replaceChildren: vi.fn((...nodes) => container.replaceChildren(...nodes)),
    cancelMeasure: vi.fn(),
    onSizeChange: vi.fn(),
    ignoreNextScrollEvent: vi.fn()
  };

  return {scrollable, state};
}

function createBubblesHarness(scrollableOpts = {}) {
  const bubbles = Object.create(ChatBubbles.prototype);
  const container = document.createElement('div');
  container.className = 'bubbles scrolled-down';
  const chatInner = document.createElement('div');
  chatInner.className = 'bubbles-inner';
  const chatContainer = document.createElement('div');
  const bubblesViewport = document.createElement('div');
  bubblesViewport.getBoundingClientRect = () => ({top: 0, bottom: 600, height: 600, left: 0, right: 400, width: 400});

  const {scrollable, state} = createMockScrollable(scrollableOpts);
  scrollable.container.append(chatInner);
  container.append(scrollable.container);

  bubbles.container = container;
  bubbles.chatInner = chatInner;
  bubbles.paddingTop = document.createElement('div');
  bubbles.paddingBottom = document.createElement('div');
  bubbles.remover = document.createElement('div');
  bubbles.scrollable = scrollable;
  bubbles.scrolledDown = true;
  bubbles.isHeavyAnimationInProgress = false;
  bubbles.isScrollingTimeout = 0;
  bubbles.scrollingToBubble = undefined;
  bubbles.bubbles = {};
  bubbles.dateMessages = {};
  bubbles.skippedMids = new Set();
  bubbles.followStack = [];
  bubbles.needUpdate = [];
  bubbles.unreaded = new Map();
  bubbles.unreadedContent = new Map();
  bubbles.unreadOut = new Set();
  bubbles.pendingSlowModeQueue = new Map();
  bubbles.changedMids = new Map();
  bubbles.updateLocalOnEdit = new Map();
  bubbles.renderNewPromises = new Set();
  bubbles.renderingMessages = new Set();
  bubbles.bubblesToEject = new Set();
  bubbles.bubblesToReplace = new Map();
  bubbles.contexts = new Map();
  bubbles.setPeerTempId = 0;
  bubbles.firstUnreadBubble = null;
  bubbles.listenerSetter = new ListenerSetter();
  bubbles.lazyLoadQueue = {lock: vi.fn(), unlock: vi.fn(), clear: vi.fn(), queueId: 1};
  bubbles.preloader = {detach: vi.fn(), detached: true};
  bubbles.bubbleGroups = {lastGroup: null, groups: [], itemsArr: [], cleanup: vi.fn()};
  bubbles.batchProcessor = {queuePromise: Promise.resolve(), clear: vi.fn()};
  bubbles.log = Object.assign(vi.fn(), {
    error: vi.fn(),
    warn: vi.fn(),
    bindPrefix: vi.fn(() => Object.assign(vi.fn(), {warn: vi.fn(), error: vi.fn()}))
  });
  bubbles.chat = {
    type: ChatType.Chat,
    peerId: 777,
    threadId: 0,
    monoforumThreadId: 0,
    messagesStorageKey: '777',
    animationGroup: 'chat-test',
    container: chatContainer,
    bubblesViewport,
    topbar: {pinnedMessage: null},
    input: {startParam: undefined, setStartParam: vi.fn()},
    appSettings: {messagesTextSize: 16},
    isBroadcast: false,
    isBot: true,
    isRestricted: false,
    isMonoforum: false,
    isAnyGroup: false,
    isBotforum: false,
    isForum: false,
    isMegagroup: false,
    isForumTopic: false,
    isPinnedMessagesNeeded: () => false,
    isStartButtonNeeded: () => false,
    onChangePeer: vi.fn(),
    finishPeerChange: vi.fn(),
    revealPreparedBackground: vi.fn(),
    dispatchEvent: vi.fn(),
    cancelPreservePaddingScroll: vi.fn(),
    hasMessages: () => true,
    getMessage: vi.fn((fullMid) => {
      const mid = typeof fullMid === 'number' ? fullMid : +String(fullMid).split('_')[1];
      return {_: 'message', mid, peerId: 777};
    }),
    getMessageByPeer: vi.fn((peerId, mid) => ({_: 'message', mid, peerId})),
    getHistoryMaxId: () => 20,
    getHistoryStorage: vi.fn(() => ({
      maxId: 20,
      history: {
        findSliceOffset: () => null,
        first: Object.assign([20, 19, 18], {isEnd: (side) => side === SliceEnd.Bottom}),
        last: Object.assign([20, 19, 18], {isEnd: () => false})
      }
    })),
    appImManager: {
      chats: [],
      getChatSavedPosition: vi.fn(() => undefined),
      clickIfSponsoredMessage: vi.fn()
    },
    bubbles
  };
  bubbles.managers = ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, files: {...__m.apiFileManager}}); return __m; })({
    appMessagesManager: {
      getDialogOnly: vi.fn(() => Promise.resolve(null)),
      getMessageByPeer: vi.fn(() => Promise.resolve(null)),
      isFetchIntervalNeeded: vi.fn(() => Promise.resolve(false)),
      markDialogUnread: vi.fn(() => Promise.resolve()),
      readHistory: vi.fn(() => Promise.resolve())
    },
    apiFileManager: {setQueueId: vi.fn()}
  });

  bubbles.initScrollHandlers();
  bubbles.scheduleCheckIntersectingVideos = vi.fn();
  bubbles.scheduleReadMetricsBatch = vi.fn();
  bubbles.getMiddleware = vi.fn(() => {
    const mw = () => true;
    mw.onClean = vi.fn();
    return mw;
  });
  bubbles.onRenderScrollSet = vi.fn();
  bubbles.loadEphemeralHistory = vi.fn();
  bubbles.onScrolledAllDown = vi.fn();
  bubbles.cleanup = vi.fn();
  bubbles.cleanupPlaceholders = vi.fn();
  bubbles.setFetchReactionsInterval = vi.fn(() => Promise.resolve());
  bubbles.setFetchHistoryInterval = vi.fn(() => Promise.resolve());

  return {bubbles, scrollable, state, chatInner, container, bubblesViewport};
}

async function flushMicrotasks(count = 6) {
  for(let i = 0; i < count; ++i) {
    await Promise.resolve();
  }
}

describe('Chat scroll-to-end regressions', () => {
  const originalResizeObserver = window.ResizeObserver;
  const originalRaf = window.requestAnimationFrame;

  afterEach(() => {
    mockDialogs.clear();
    window.ResizeObserver = originalResizeObserver;
    window.requestAnimationFrame = originalRaf;
    vi.restoreAllMocks();
  });

  it('scrollToEnd pins to exact bottom when smooth scroll lands short or height grows on the next frame', async() => {
    const rafCallbacks = [];
    window.requestAnimationFrame = vi.fn((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const {bubbles, scrollable, state} = createBubblesHarness({
      scrollSize: 2000,
      clientSize: 600,
      scrollPosition: 800
    });

    // Simulate smooth scroll landing 42px short of the true bottom
    bubbles.scrollToBubble = vi.fn(async() => {
      scrollable.scrollPosition = 1358;
      scrollable.lastScrollDirection = 1;
    });

    const onScrollSpy = vi.spyOn(bubbles, 'onScroll');
    await bubbles.scrollToEnd();

    expect(scrollable.getDistanceToEnd()).toBe(0);
    expect(scrollable.scrollPosition).toBe(1400);
    expect(scrollable.setScrollPositionSilently).toHaveBeenCalledWith(2000);
    expect(onScrollSpy).toHaveBeenCalledWith(true, undefined, true);
    expect(bubbles.scrolledDown).toBe(true);

    // Simulate async height growth right before the post-scroll rAF settles
    state.scrollSize = 2320;
    expect(scrollable.getDistanceToEnd()).toBe(320);

    while(rafCallbacks.length) {
      rafCallbacks.shift()(16);
    }

    expect(scrollable.getDistanceToEnd()).toBe(0);
    expect(scrollable.scrollPosition).toBe(1720);
    expect(scrollable.setScrollPositionSilently).toHaveBeenLastCalledWith(2320);
  });

  it('scrollToEnd does not yank back to bottom if user scrolled up during smooth scroll', async() => {
    const rafCallbacks = [];
    window.requestAnimationFrame = vi.fn((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const {bubbles, scrollable} = createBubblesHarness({
      scrollSize: 2000,
      clientSize: 600,
      scrollPosition: 900
    });

    bubbles.scrollToBubble = vi.fn(async() => {
      scrollable.scrollPosition = 1100;
      scrollable.lastScrollDirection = -1;
    });

    await bubbles.scrollToEnd();
    while(rafCallbacks.length) {
      rafCallbacks.shift()(16);
    }

    expect(scrollable.scrollPosition).toBe(1100);
    expect(scrollable.setScrollPositionSilently).not.toHaveBeenCalled();
  });

  it('message_edit keeps chat pinned to bottom when bot expands last message, and does not jump when scrolled up', async() => {
    const rafCallbacks = [];
    window.requestAnimationFrame = vi.fn((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const {bubbles, scrollable, state} = createBubblesHarness({
      scrollSize: 1600,
      clientSize: 600,
      scrollPosition: 1000
    });

    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubbles.bubbles['777_42'] = bubble;
    bubbles.safeRenderMessage = vi.fn(async({message}) => {
      // Bot edits "uploading video" -> taller video + inline buttons (+420px)
      state.scrollSize += 420;
      return {bubble, message};
    });

    bubbles.initBubbleListeners();

    try {
      // 1. User is at the bottom -> edit must keep chat pinned to exact bottom
      rootScope.dispatchEventSingle('message_edit', {
        storageKey: '777',
        message: {_: 'message', peerId: 777, mid: 42, message: 'Video uploaded'}
      });
      await flushMicrotasks();
      while(rafCallbacks.length) {
        rafCallbacks.shift()(16);
      }

      expect(scrollable.getDistanceToEnd()).toBe(0);
      expect(scrollable.scrollPosition).toBe(1420);
      expect(bubbles.scrolledDown).toBe(true);

      // 2. User scrolls far up -> edit must NOT jump to bottom
      scrollable.setScrollPositionSilently.mockClear();
      scrollable.scrollPosition = 200;
      scrollable.lastScrollPosition = 200;
      scrollable.lastScrollDirection = -1;
      bubbles.scrolledDown = false;

      rootScope.dispatchEventSingle('message_edit', {
        storageKey: '777',
        message: {_: 'message', peerId: 777, mid: 42, message: 'Edited again'}
      });
      await flushMicrotasks();
      while(rafCallbacks.length) {
        rafCallbacks.shift()(16);
      }

      expect(scrollable.scrollPosition).toBe(200);
      expect(scrollable.setScrollPositionSilently).not.toHaveBeenCalled();
    }
    finally {
      bubbles.listenerSetter.removeAll();
    }
  });

  it('_renderNewMessage triggers scrollToEnd for bot replies when near bottom even if scrolledDown flag lagged', async() => {
    const rafCallbacks = [];
    window.requestAnimationFrame = vi.fn((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const {bubbles, scrollable, state} = createBubblesHarness({
      scrollSize: 1800,
      clientSize: 600,
      scrollPosition: 1120
    });
    // distanceToEnd is 80 (< SCROLLED_DOWN_THRESHOLD), scrolledDown temporarily stale false
    bubbles.scrolledDown = false;
    bubbles.setTopPadding = vi.fn(() => ({isPaddingNeeded: false, unsetPadding: undefined}));
    bubbles.performHistoryResult = vi.fn(async() => {
      state.scrollSize = 2150;
    });
    bubbles.scrollToBubble = vi.fn(async() => {
      scrollable.scrollPosition = 1500; // lands 50px short
      scrollable.lastScrollDirection = 1;
    });

    await bubbles._renderNewMessage({_: 'message', peerId: 777, mid: 99, message: 'Bot reply'});
    await flushMicrotasks();
    while(rafCallbacks.length) {
      rafCallbacks.shift()(16);
    }

    expect(bubbles.scrollToBubble).toHaveBeenCalledWith(bubbles.chatInner, 'end', undefined, undefined);
    expect(scrollable.getDistanceToEnd()).toBe(0);
    expect(scrollable.scrollPosition).toBe(1550);
    expect(bubbles.scrolledDown).toBe(true);
  });

  it('opening an unread chat where unread messages fit in viewport scrolls to bottom (both !samePeer and samePeer) and re-pins after async height growth', async() => {
    const rafCallbacks = [];
    window.requestAnimationFrame = vi.fn((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    // --- Case 1: !samePeer with tall chat (> 99999px) and unread fitting in viewport ---
    const {bubbles, scrollable, state} = createBubblesHarness({
      scrollSize: 120000,
      clientSize: 600,
      scrollPosition: 0,
      loadedBottom: true
    });

    mockDialogs.set(777, {
      _: 'dialog',
      peerId: 777,
      read_inbox_max_id: 17,
      top_message: 20,
      unread_count: 3
    });

    const firstUnread = document.createElement('div');
    firstUnread.className = 'bubble is-first-unread';
    firstUnread.getBoundingClientRect = () => ({top: 200, bottom: 320, height: 120});

    const lastBubble = document.createElement('div');
    lastBubble.className = 'bubble';
    lastBubble.getBoundingClientRect = () => ({top: 340, bottom: 520, height: 180});

    bubbles.getHistory1 = vi.fn(() => ({
      cached: true,
      promise: Promise.resolve().then(() => {
        bubbles.chatInner.append(firstUnread, lastBubble);
        bubbles.firstUnreadBubble = firstUnread;
        bubbles.bubbleGroups.lastGroup = {lastItem: {bubble: lastBubble}};
      }),
      waitPromise: Promise.resolve()
    }));
    bubbles.getMountedBubble = vi.fn(async() => ({bubble: firstUnread}));
    bubbles.observeChatInnerResize = vi.fn();
    bubbles.destroyResizeObserver = vi.fn();

    let resolveHeavy;
    mockGetHeavyAnimationPromise.mockImplementationOnce(() => new Promise((resolve) => {
      resolveHeavy = resolve;
    }));

    const res = await bubbles.setPeer({peerId: 777, samePeer: false, sameSearch: false});
    await res.promise;

    // Initial mount scrolled to exact scrollSize (120000), NOT hardcoded 99999
    expect(scrollable.setScrollPositionSilently).toHaveBeenCalledWith(120000);
    expect(scrollable.getDistanceToEnd()).toBe(0);
    expect(scrollable.scrollPosition).toBe(119400);

    // Async height growth before afterSetPromise resolves (e.g. input/media/keyboard)
    state.scrollSize = 120350;
    expect(scrollable.getDistanceToEnd()).toBe(350);

    resolveHeavy();
    await flushMicrotasks();

    expect(scrollable.getDistanceToEnd()).toBe(0);
    expect(scrollable.scrollPosition).toBe(119750);

    // Further height growth before post-mount fastRaf
    state.scrollSize = 120500;
    while(rafCallbacks.length) {
      rafCallbacks.shift()(16);
    }

    expect(scrollable.getDistanceToEnd()).toBe(0);
    expect(scrollable.scrollPosition).toBe(119900);

    // --- Case 2: samePeer && sameSearch with unread fitting in viewport calls scrollToEnd ---
    bubbles.shouldJumpToEndInsteadOfUnread = vi.fn(() => false);
    const scrollToEndSpy = vi.spyOn(bubbles, 'scrollToEnd').mockResolvedValue();
    const scrollToBubbleSpy = vi.spyOn(bubbles, 'scrollToBubble').mockResolvedValue();

    await bubbles.setPeer({peerId: 777, samePeer: true, sameSearch: true});

    expect(scrollToEndSpy).toHaveBeenCalledTimes(1);
    expect(scrollToBubbleSpy).not.toHaveBeenCalled();
  });

  it('chatInner ResizeObserver auto-pins on height growth when scrolledDown and ignores when scrolled up', () => {
    const instances = [];
    class FakeResizeObserver {
      constructor(cb) {
        this.cb = cb;
        this.observed = [];
        this.disconnected = false;
        instances.push(this);
      }
      observe(el) {
        this.observed.push(el);
      }
      disconnect() {
        this.disconnected = true;
      }
    }
    window.ResizeObserver = FakeResizeObserver;

    const {bubbles, scrollable, state, chatInner} = createBubblesHarness({
      scrollSize: 1500,
      clientSize: 600,
      scrollPosition: 900,
      loadedBottom: true
    });

    bubbles.createResizeObserver();
    const chatInnerObserver = instances.find((inst) => inst.observed.includes(chatInner));
    expect(chatInnerObserver).toBeDefined();

    // Baseline measurement (first callback sets prevHeight = 1500)
    chatInnerObserver.cb([{contentRect: {height: 1500}}]);
    expect(scrollable.setScrollPositionSilently).not.toHaveBeenCalled();

    // Content grows (e.g. decoded video / webPage / inline keyboard) while scrolledDown
    state.scrollSize = 1860;
    chatInnerObserver.cb([{contentRect: {height: 1860}}]);

    expect(scrollable.getDistanceToEnd()).toBe(0);
    expect(scrollable.scrollPosition).toBe(1260);
    expect(scrollable.setScrollPositionSilently).toHaveBeenCalledWith(1860);

    // User scrolled up -> must NOT auto-pin on height growth
    scrollable.setScrollPositionSilently.mockClear();
    bubbles.scrolledDown = false;
    scrollable.scrollPosition = 300;
    scrollable.lastScrollPosition = 300;
    state.scrollSize = 2100;
    chatInnerObserver.cb([{contentRect: {height: 2100}}]);

    expect(scrollable.scrollPosition).toBe(300);
    expect(scrollable.setScrollPositionSilently).not.toHaveBeenCalled();

    // Even if scrolledDown is true, if lastScrollDirection < 0 (user nudged up), do NOT auto-pin
    bubbles.scrolledDown = true;
    scrollable.scrollPosition = 1400;
    scrollable.lastScrollDirection = -1;
    state.scrollSize = 2250;
    chatInnerObserver.cb([{contentRect: {height: 2250}}]);

    expect(scrollable.scrollPosition).toBe(1400);
    expect(scrollable.setScrollPositionSilently).not.toHaveBeenCalled();

    // destroyResizeObserver disconnects both observers cleanly
    bubbles.destroyResizeObserver();
    expect(instances.every((inst) => inst.disconnected)).toBe(true);
    expect(bubbles.resizeObserver).toBeUndefined();
    expect(bubbles.chatInnerResizeObserver).toBeUndefined();
  });

  it('clicking an already-open chat or calling scrollToEnd when already at bottom never scrolls upward', async() => {
    const {bubbles, scrollable, chatInner} = createBubblesHarness({
      scrollSize: 2000,
      clientSize: 600,
      scrollPosition: 1400,
      loadedBottom: true
    });

    // Simulate paddingBottom > containerRect.bottom - bubblesViewportRect.bottom, which previously
    // made fastSmoothScroll compute a negative path and scroll the chat upward!
    scrollable.container.getBoundingClientRect = () => ({top: 0, bottom: 600, height: 600});
    chatInner.getBoundingClientRect = () => ({top: -1480, bottom: 520, height: 2000});

    const scrollIntoViewSpy = vi.fn(() => Promise.resolve());
    scrollable.scrollIntoViewNew = scrollIntoViewSpy;

    const topBubble = document.createElement('div');
    topBubble.className = 'bubble';
    chatInner.append(topBubble);
    bubbles.getMountedBubble = vi.fn(async() => ({bubble: topBubble}));

    // 1. Clicking the already-open chat when already at the bottom must be a no-op (never scroll up)
    await bubbles.setPeer({peerId: 777, samePeer: true, sameSearch: true});
    expect(scrollIntoViewSpy).not.toHaveBeenCalled();
    expect(scrollable.scrollPosition).toBe(1400);
    expect(scrollable.getDistanceToEnd()).toBe(0);

    // 2. When 20px above bottom (e.g. small new message), scrollToBubble(chatInner, 'end')
    // must compute a positive path equal to distanceToEnd (20), NEVER negative!
    scrollable.scrollPosition = 1380;
    chatInner.getBoundingClientRect = () => ({top: -1460, bottom: 540, height: 2000});

    let capturedOptions;
    scrollable.scrollIntoViewNew = vi.fn((options) => {
      capturedOptions = options;
      const elemRect = options.element.getBoundingClientRect();
      const contRect = scrollable.container.getBoundingClientRect();
      const path = elemRect.bottom - contRect.bottom + options.margin;
      scrollable.scrollPosition += path;
      scrollable.lastScrollDirection = path > 0 ? 1 : (path < 0 ? -1 : 0);
      return Promise.resolve();
    });

    await bubbles.scrollToEnd();
    expect(capturedOptions).toBeDefined();
    expect(capturedOptions.margin).toBe(80);
    expect(scrollable.scrollPosition).toBe(1400);
    expect(scrollable.getDistanceToEnd()).toBe(0);
    expect(scrollable.lastScrollDirection).toBeGreaterThanOrEqual(0);
  });
});
