import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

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

import Chat from '@components/chat/chat';
import ChatBubbles from '@components/chat/bubbles';
import {ChatType} from '@components/chat/chatType';
import {
  HISTORY_SKELETON_DELAY_MS,
  attachHistorySkeleton,
  detachHistorySkeleton
} from '@components/chat/historySkeleton';
import LruCache from '@helpers/lruCache';
import {APP_TABS, AppImManager, MAX_CACHED_CHATS} from '@lib/appImManager';
import {mockBackend} from '@/tests/helpers/mockBackend';

function mockCanvas2dContext() {
  return vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function() {
    return {
      canvas: this,
      fillStyle: '',
      globalCompositeOperation: '',
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      roundRect: vi.fn(),
      createLinearGradient: vi.fn(() => ({addColorStop: vi.fn()})),
      createPattern: vi.fn(() => ({})),
      drawImage: vi.fn(),
      scale: vi.fn(),
      translate: vi.fn(),
      save: vi.fn(),
      restore: vi.fn()
    };
  });
}

async function flushMicrotasks(count = 6) {
  for(let i = 0; i < count; ++i) {
    await Promise.resolve();
  }
}

beforeEach(() => {
  mockBackend({
    files: {setQueueId: vi.fn()},
    peers: {getPeerMigratedTo: vi.fn(() => Promise.resolve(undefined))}
  });
});

function createColdSwitchHarness() {
  const manager = Object.create(AppImManager.prototype);
  const chatsContainer = document.createElement('div');
  manager.chats = [];
  manager.chatsContainer = chatsContainer;
  manager.chatPositions = {};
  manager.tabId = APP_TABS.CHAT;
  manager.prevTab = undefined;
  manager.log = {error: vi.fn(), warn: vi.fn()};
  manager.managers = {
    apiFileManager: {setQueueId: vi.fn()},
    appPeersManager: {getPeerMigratedTo: vi.fn(() => Promise.resolve(undefined))}
  };
  manager.appChatBackground = {
    getReadyPromise: vi.fn(() => Promise.resolve())
  };
  manager.dispatchEvent = vi.fn();
  manager.saveChatPosition = vi.fn();
  manager.selectTab = vi.fn((tabId) => {
    manager.tabId = tabId;
  });
  manager.warmChats = new LruCache({
    maxSize: MAX_CACHED_CHATS,
    onEvict: (_key, warmChat) => manager.destroyWarmChatInstance(warmChat)
  });

  const activeContainer = document.createElement('div');
  activeContainer.className = 'chat tabs-tab active';
  chatsContainer.append(activeContainer);
  const chatA = {
    peerId: 101,
    type: ChatType.Chat,
    inited: true,
    animationGroup: 'chat-101',
    container: activeContainer,
    bubbles: {
      lazyLoadQueue: {queueId: 101},
      scrollable: {
        scrollPosition: 400,
        setScrollPositionSilently: vi.fn(),
        onScroll: vi.fn()
      }
    },
    topbar: {pinnedMessage: {setCorrectIndex: vi.fn()}},
    publishBackground: vi.fn(() => Promise.resolve()),
    revealPreparedBackground: vi.fn(),
    beforeDestroy: vi.fn(),
    destroy: vi.fn()
  };

  manager.chats.push(chatA);
  manager.prevTab = activeContainer;

  return {manager, chatA, chatsContainer};
}

describe('First-click chat open flicker regressions', () => {
  const originalRaf = window.requestAnimationFrame;

  afterEach(() => {
    vi.useRealTimers();
    window.requestAnimationFrame = originalRaf;
    vi.restoreAllMocks();
  });

  describe('historySkeleton grace delay and synchronous removal', () => {
    it('does not paint or attach canvas when cold history settles within the grace window', () => {
      vi.useFakeTimers();
      mockCanvas2dContext();

      const container = document.createElement('div');
      container.className = 'bubbles';
      const bubbles = {container};

      const placeholder = attachHistorySkeleton(bubbles);
      expect(bubbles.historySkeleton).toBe(placeholder);
      expect(container.querySelector('.history-skeleton-canvas')).toBeNull();

      // History arrives at 80ms (< HISTORY_SKELETON_DELAY_MS)
      vi.advanceTimersByTime(80);
      expect(container.querySelector('.history-skeleton-canvas')).toBeNull();

      const detachSpy = vi.spyOn(placeholder, 'detach');
      detachHistorySkeleton(bubbles);
      expect(detachSpy).toHaveBeenCalledTimes(1);
      expect(bubbles.historySkeleton).toBeUndefined();

      // Advancing past grace window must never mount a cancelled skeleton
      vi.advanceTimersByTime(HISTORY_SKELETON_DELAY_MS + 50);
      expect(container.querySelector('.history-skeleton-canvas')).toBeNull();
    });

    it('fades in subtle skeleton only after grace delay and removes canvas synchronously on detach', () => {
      vi.useFakeTimers();
      mockCanvas2dContext();
      const rafCallbacks = [];
      window.requestAnimationFrame = vi.fn((cb) => {
        rafCallbacks.push(cb);
        return rafCallbacks.length;
      });

      const container = document.createElement('div');
      container.className = 'bubbles';
      container.getBoundingClientRect = () => ({width: 600, height: 800});
      const bubbles = {container};

      const placeholder = attachHistorySkeleton(bubbles);
      vi.advanceTimersByTime(HISTORY_SKELETON_DELAY_MS);

      const canvas = container.querySelector('.history-skeleton-canvas');
      expect(canvas).toBe(placeholder.canvas);
      expect(canvas.classList.contains('is-visible')).toBe(false);

      const pendingRafs = rafCallbacks.splice(0);
      for(const cb of pendingRafs) {
        cb(16);
      }
      expect(canvas.classList.contains('is-visible')).toBe(true);

      // Detach must remove the canvas immediately (no 150ms erase wipe over newly mounted bubbles)
      detachHistorySkeleton(bubbles);
      expect(container.querySelector('.history-skeleton-canvas')).toBeNull();
      expect(bubbles.historySkeleton).toBeUndefined();
    });

    it('positions .history-skeleton-canvas inside .bubbles as non-interactive overlay', () => {
      const scss = readFileSync(resolve('src/scss/partials/chat/_bubbles.scss'), 'utf8');
      expect(scss).toContain('.history-skeleton-canvas');
      expect(scss).toContain('position: absolute;');
      expect(scss).toContain('pointer-events: none;');
    });
  });

  describe('AppImManager.setPeer cold top-level swap without blank frame', () => {
    it('keeps previous chat visibly active until cold chat finishes rendering, then swaps atomically', async() => {
      vi.useFakeTimers();
      const {manager, chatA} = createColdSwitchHarness();

      let resolveColdHistory;
      const coldHistoryPromise = new Promise((resolve) => {
        resolveColdHistory = resolve;
      });
      const revealBgSpy = vi.fn();
      vi.spyOn(Chat.prototype, 'setPeer').mockImplementation(function(opts) {
        this.peerId = opts.peerId;
        this.inited = true;
        this.revealPreparedBackground = revealBgSpy;
        return Promise.resolve({cached: false, promise: coldHistoryPromise});
      });

      const setPeerDone = manager.setPeer({peerId: 202});
      await setPeerDone;

      const chatB = manager.chats[0];
      expect(chatB).not.toBe(chatA);

      // While cold chat B is loading (< 120ms), chat A must stay visibly active (no blank column!)
      expect(chatA.container.classList.contains('active')).toBe(true);
      expect(chatA.container.classList.contains('is-warm-parked')).toBe(false);
      expect(chatB.container.classList.contains('active')).toBe(false);
      expect(revealBgSpy).not.toHaveBeenCalled();

      // Cold history resolves at 50ms -> chat B activates and chat A parks in the same turn
      await vi.advanceTimersByTimeAsync(50);
      expect(chatA.container.classList.contains('active')).toBe(true);
      expect(chatB.container.classList.contains('active')).toBe(false);

      resolveColdHistory();
      await flushMicrotasks();

      expect(chatB.container.classList.contains('active')).toBe(true);
      expect(chatA.container.classList.contains('active')).toBe(false);
      expect(chatA.container.classList.contains('is-warm-parked')).toBe(true);
      expect(manager.warmChats.has(manager.getWarmChatKey(chatA))).toBe(true);
      expect(revealBgSpy).toHaveBeenCalledTimes(1);
    });

    it('falls back to activating cold chat at 120ms when network is slow so clicks never feel dead', async() => {
      vi.useFakeTimers();
      const {manager, chatA} = createColdSwitchHarness();

      vi.spyOn(Chat.prototype, 'setPeer').mockImplementation(function(opts) {
        this.peerId = opts.peerId;
        this.inited = true;
        this.revealPreparedBackground = vi.fn();
        return Promise.resolve({cached: false, promise: new Promise(() => {})});
      });

      await manager.setPeer({peerId: 303});
      const chatB = manager.chats[0];

      await vi.advanceTimersByTimeAsync(80);
      expect(chatA.container.classList.contains('active')).toBe(true);
      expect(chatB.container.classList.contains('active')).toBe(false);

      await vi.advanceTimersByTimeAsync(50);
      expect(chatB.container.classList.contains('active')).toBe(true);
      expect(chatA.container.classList.contains('active')).toBe(false);
      expect(chatA.container.classList.contains('is-warm-parked')).toBe(true);
    });

    it('restores still-visible previous chat cleanly if user clicks back to it before cold swap activates', async() => {
      vi.useFakeTimers();
      const {manager, chatA} = createColdSwitchHarness();

      const beforeDestroySpy = vi.spyOn(Chat.prototype, 'beforeDestroy').mockImplementation(() => {});
      const destroySpy = vi.spyOn(Chat.prototype, 'destroy').mockImplementation(() => {});
      vi.spyOn(Chat.prototype, 'setPeer').mockImplementation(function(opts) {
        this.peerId = opts.peerId;
        this.inited = true;
        return Promise.resolve({cached: false, promise: new Promise(() => {})});
      });

      await manager.setPeer({peerId: 404});
      expect(manager.chats[0]).not.toBe(chatA);
      expect(chatA.container.classList.contains('active')).toBe(true);

      // User clicks back to chat A before chat 404 activates
      await manager.setPeer({peerId: 101});
      expect(manager.chats[0]).toBe(chatA);
      expect(chatA.container.classList.contains('active')).toBe(true);
      expect(chatA.container.classList.contains('is-warm-parked')).toBe(false);
      expect(beforeDestroySpy).toHaveBeenCalledTimes(1);
      expect(destroySpy).toHaveBeenCalledTimes(1);

      // Old fallback timer must not disturb restored chat A
      await vi.advanceTimersByTimeAsync(200);
      expect(manager.chats[0]).toBe(chatA);
      expect(chatA.container.classList.contains('active')).toBe(true);
    });
  });

  describe('Cold open initial history batch size and offscreen background reveal', () => {
    it('fetches a viewport-filling initial batch (>= 18) on first chat open', async() => {
      const bubbles = Object.create(ChatBubbles.prototype);
      bubbles.isFirstLoad = true;
      bubbles.log = Object.assign(vi.fn(), {error: vi.fn(), warn: vi.fn()});
      bubbles.scrollable = {loadedAll: {top: false, bottom: false}, onScroll: vi.fn()};
      bubbles.chat = {
        type: ChatType.Chat,
        peerId: 505,
        isBroadcast: false,
        getHistoryStorage: () => ({
          history: {
            slice: {isEnd: () => false, slice: () => []},
            sliceMe: () => null
          }
        })
      };
      bubbles.getRenderedHistory = () => [];
      bubbles.performHistoryResult = vi.fn(() => Promise.resolve());
      const requestHistorySpy = vi.fn(() => Promise.resolve({
        cached: false,
        result: Promise.resolve({history: []})
      }));
      bubbles.requestHistory = requestHistorySpy;

      await bubbles.getHistory('0_0', true, false, undefined, false);
      expect(requestHistorySpy).toHaveBeenCalledTimes(1);
      const requestedLimit = requestHistorySpy.mock.calls[0][1];
      expect(requestedLimit).toBeGreaterThanOrEqual(18);
    });

    it('defers revealPreparedBackground while chat container is offscreen during cold swap', async() => {
      mockCanvas2dContext();
      const bubbles = Object.create(ChatBubbles.prototype);
      const chatContainer = document.createElement('div');
      chatContainer.className = 'chat tabs-tab'; // not yet .active (offscreen)
      const revealBgSpy = vi.fn();

      bubbles.setPeerTempId = 0;
      bubbles.container = document.createElement('div');
      bubbles.chatInner = document.createElement('div');
      bubbles.paddingTop = document.createElement('div');
      bubbles.paddingBottom = document.createElement('div');
      bubbles.followStack = [];
      bubbles.skippedMids = new Set();
      bubbles.dateMessages = {};
      bubbles.bubbles = {};
      bubbles.emptyPlaceholderBubble = undefined;
      bubbles.historySkeleton = undefined;
      bubbles.preloader = {detach: vi.fn(), detached: true};
      bubbles.lazyLoadQueue = {queueId: 1, lock: vi.fn(), unlock: vi.fn()};
      bubbles.scrollable = {
        loadedAll: {top: false, bottom: false},
        replaceChildren: vi.fn(),
        onScroll: vi.fn()
      };
      bubbles.log = Object.assign(vi.fn(), {
        warn: vi.fn(),
        error: vi.fn(),
        bindPrefix: vi.fn(() => Object.assign(vi.fn(), {warn: vi.fn(), error: vi.fn()}))
      });
      bubbles.cleanup = vi.fn();
      bubbles.destroyResizeObserver = vi.fn();
      bubbles.managers = {
        apiFileManager: {setQueueId: vi.fn()}
      };
      bubbles.chat = {
        peerId: 606,
        type: ChatType.Chat,
        bubbles,
        container: chatContainer,
        animationGroup: 'chat-606',
        isRestricted: false,
        isBroadcast: false,
        isMegagroup: false,
        isAnyGroup: false,
        isBot: false,
        isStartButtonNeeded: vi.fn(() => false),
        onChangePeer: vi.fn(),
        finishPeerChange: vi.fn(),
        revealPreparedBackground: revealBgSpy,
        getMessage: vi.fn(() => undefined),
        getHistoryStorage: vi.fn(() => ({
          maxId: 0,
          history: {findSliceOffset: () => null}
        })),
        appImManager: {
          getChatSavedPosition: vi.fn(() => undefined)
        }
      };
      bubbles.getHistory1 = vi.fn(() => Promise.resolve({
        cached: false,
        promise: new Promise(() => {}),
        waitPromise: new Promise(() => {})
      }));

      await bubbles.setPeer({peerId: 606, samePeer: false, sameSearch: false});
      expect(revealBgSpy).not.toHaveBeenCalled();

      detachHistorySkeleton(bubbles);
    });
  });
});
