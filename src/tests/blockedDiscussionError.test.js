import {afterEach, describe, expect, it, vi} from 'vitest';

const mockApiManagerProxy = vi.hoisted(() => ({
  getChat: vi.fn(() => undefined),
  getUser: vi.fn(() => undefined),
  getPeer: vi.fn(() => undefined),
  getMessageByPeer: vi.fn(() => undefined),
  isForum: vi.fn(() => false),
  isBotforum: vi.fn(() => false),
  updateTabState: vi.fn(),
  getAppConfig: vi.fn(() => Promise.resolve({}))
}));

const mockToastNew = vi.hoisted(() => vi.fn());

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
  default: mockApiManagerProxy
}));

vi.mock('@components/toast', () => ({
  toastNew: mockToastNew,
  toast: vi.fn(),
  hideToast: vi.fn()
}));

import ChatBubbles from '@components/chat/bubbles';
import {ChatType} from '@components/chat/chatType';
import animationIntersector from '@components/animationIntersector';
import appNavigationController from '@components/appNavigationController';
import {
  APP_TABS,
  AppImManager,
  MAX_CACHED_CHATS,
  getInaccessibleChatLangKey,
  isInaccessibleChatError,
  isPeerForbidden
} from '@lib/appImManager';
import LruCache from '@helpers/lruCache';
import {mockBackend} from '@/tests/helpers/mockBackend';

const flushMicrotasks = async() => {
  for(let i = 0; i < 6; ++i) {
    await Promise.resolve();
  }
};

function createImManagerHarness({
  chatSetPeer = vi.fn(() => Promise.resolve({cached: false, promise: Promise.resolve()})),
  reloadMessage = vi.fn(() => Promise.resolve(undefined)),
  getDiscussionMessage = vi.fn(() => Promise.resolve(undefined))
} = {}) {
  const manager = Object.create(AppImManager.prototype);
  const chatsContainer = document.createElement('div');

  const makeChat = (peerId, type = ChatType.Chat, setPeerImpl = chatSetPeer) => {
    const container = document.createElement('div');
    container.className = 'chat tabs-tab';
    chatsContainer.append(container);
    return {
      peerId,
      type,
      inited: true,
      container,
      sharedMediaTab: {peerId},
      setPeer: setPeerImpl,
      publishBackground: vi.fn(() => Promise.resolve()),
      beforeDestroy: vi.fn(),
      destroy: vi.fn()
    };
  };

  const parentChat = makeChat(-1159049615, ChatType.Chat);
  parentChat.container.classList.add('active');
  manager.chats = [parentChat];
  manager.chatsContainer = chatsContainer;
  manager.chatPositions = {};
  manager.tabId = APP_TABS.CHAT;
  manager.prevTab = parentChat.container;
  manager.log = {error: vi.fn(), warn: vi.fn()};
  manager.managers = ((__m) => { mockBackend({files: {...__m.apiFileManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, chats: {...__m.appChatsManager}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, dialogs: {...__m.dialogsStorage}}); return __m; })({
    apiFileManager: {setQueueId: vi.fn()},
    appPeersManager: {
      getPeerMigratedTo: vi.fn(() => Promise.resolve(undefined)),
      isBotforum: vi.fn(() => Promise.resolve(false))
    },
    appChatsManager: {
      isForum: vi.fn(() => Promise.resolve(false))
    },
    appMessagesManager: {
      reloadMessage,
      getDiscussionMessage
    },
    dialogsStorage: {
      getForumTopicOrReload: vi.fn(() => Promise.resolve(undefined))
    }
  });
  manager.appChatBackground = {
    getReadyPromise: vi.fn(() => Promise.resolve())
  };
  manager.dispatchEvent = vi.fn();
  manager.saveChatPosition = vi.fn();
  manager.selectTab = vi.fn((tabId) => {
    manager.tabId = tabId;
  });
  manager.chatsSelectTab = vi.fn((targetChat) => {
    if(manager.prevTab) {
      manager.prevTab.classList.remove('active');
    }
    targetChat.container.classList.add('active');
    manager.prevTab = targetChat.container;
  });
  manager.warmChats = new LruCache({
    maxSize: MAX_CACHED_CHATS,
    onEvict: (_key, warmChat) => manager.destroyWarmChatInstance(warmChat)
  });

  return {manager, parentChat, makeChat};
}

function createBubblesForReplies({
  peerId = -1159049615,
  repliesChannelId = 1745107036,
  getDiscussionMessage = vi.fn(() => Promise.resolve({peerId: -1745107036, mid: 4295333878})),
  setInnerPeer = vi.fn(() => Promise.resolve())
} = {}) {
  const bubbles = Object.create(ChatBubbles.prototype);
  const appImManager = Object.create(AppImManager.prototype);
  appImManager.setInnerPeer = setInnerPeer;
  appImManager.openThread = vi.fn(() => Promise.resolve());

  const message = {
    _: 'message',
    mid: 500,
    peerId,
    replies: {
      _: 'messageReplies',
      channel_id: repliesChannelId
    }
  };

  bubbles.log = Object.assign(vi.fn(), {error: vi.fn(), warn: vi.fn()});
  bubbles.managers = ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
    appMessagesManager: {
      getMessageWithReplies: vi.fn(() => Promise.resolve(message)),
      getDiscussionMessage
    }
  });
  bubbles.chat = {
    peerId,
    appImManager,
    getMessage: vi.fn(() => message)
  };

  return {bubbles, appImManager, getDiscussionMessage, setInnerPeer};
}

describe('Blocked discussion group / Leave a comment error handling', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    mockApiManagerProxy.getChat.mockReset().mockReturnValue(undefined);
    mockApiManagerProxy.getPeer.mockReset().mockReturnValue(undefined);
    mockToastNew.mockReset();
  });

  describe('Access error & forbidden peer helpers', () => {
    it('detects channelForbidden / chatForbidden peers and inaccessible error types', () => {
      mockApiManagerProxy.getChat.mockImplementation((chatId) => {
        if(chatId === 1745107036) {
          return {_: 'channelForbidden', id: 1745107036, pFlags: {megagroup: true}, title: 'Blocked Group'};
        }
        return undefined;
      });

      expect(isPeerForbidden(-1745107036)).toBe(true);
      expect(isPeerForbidden(-999999)).toBe(false);
      expect(isPeerForbidden(12345)).toBe(false);
      expect(getInaccessibleChatLangKey(-1745107036, true)).toBe('Community.GroupNotAccessible');

      for(const type of ['CHANNEL_PRIVATE', 'USER_BANNED_IN_CHANNEL', 'CHAT_FORBIDDEN', 'CHANNEL_INVALID']) {
        expect(isInaccessibleChatError({type})).toBe(true);
      }
      expect(isInaccessibleChatError({type: 'MSG_ID_INVALID'}, false)).toBe(false);
      expect(isInaccessibleChatError({type: 'MSG_ID_INVALID'}, true)).toBe(true);
    });
  });

  describe('ChatBubbles.handleRepliesClick ("Leave a comment")', () => {
    it('shows GroupNotAccessible toast and does not open a thread when discussion group is already channelForbidden', async() => {
      mockApiManagerProxy.getChat.mockReturnValue({
        _: 'channelForbidden',
        id: 1745107036,
        pFlags: {megagroup: true},
        title: 'Blocked Group'
      });
      const {bubbles, getDiscussionMessage, setInnerPeer} = createBubblesForReplies();

      await bubbles.handleRepliesClick('-1159049615_500');

      expect(mockToastNew).toHaveBeenCalledWith({langPackKey: 'Community.GroupNotAccessible'});
      expect(getDiscussionMessage).not.toHaveBeenCalled();
      expect(setInnerPeer).not.toHaveBeenCalled();
    });

    it('bails with GroupNotAccessible toast if getDiscussionMessage populates channelForbidden', async() => {
      const {bubbles, setInnerPeer} = createBubblesForReplies({
        getDiscussionMessage: vi.fn(async() => {
          // Simulate saveApiPeers populating channelForbidden from getDiscussionMessage response
          mockApiManagerProxy.getChat.mockReturnValue({
            _: 'channelForbidden',
            id: 1745107036,
            pFlags: {megagroup: true},
            title: 'Blocked Group'
          });
          return {peerId: -1745107036, mid: 4295333878};
        })
      });

      await bubbles.handleRepliesClick('-1159049615_500');

      expect(mockToastNew).toHaveBeenCalledWith({langPackKey: 'Community.GroupNotAccessible'});
      expect(setInnerPeer).not.toHaveBeenCalled();
    });

    it('handles getDiscussionMessage rejecting with CHANNEL_PRIVATE or USER_BANNED_IN_CHANNEL without unhandled rejection', async() => {
      for(const type of ['CHANNEL_PRIVATE', 'USER_BANNED_IN_CHANNEL', 'CHAT_FORBIDDEN', 'MSG_ID_INVALID', 'CHANNEL_INVALID']) {
        mockToastNew.mockReset();
        const {bubbles, setInnerPeer} = createBubblesForReplies({
          getDiscussionMessage: vi.fn(() => Promise.reject({type}))
        });

        await expect(bubbles.handleRepliesClick('-1159049615_500')).resolves.toBeUndefined();
        expect(mockToastNew).toHaveBeenCalledWith({langPackKey: 'Community.GroupNotAccessible'});
        expect(setInnerPeer).not.toHaveBeenCalled();
      }
    });
  });

  describe('AppImManager.openThread / openComment / setInnerPeer guards', () => {
    it('openThread refuses channelForbidden peer and handles reloadMessage CHANNEL_PRIVATE', async() => {
      mockApiManagerProxy.getChat.mockReturnValue({
        _: 'channelForbidden',
        id: 1745107036,
        pFlags: {megagroup: true}
      });
      const {manager} = createImManagerHarness();
      const setInnerPeerSpy = vi.spyOn(manager, 'setInnerPeer');

      await manager.openThread({peerId: -1745107036, threadId: 4295333878});
      expect(mockToastNew).toHaveBeenCalledWith({langPackKey: 'Community.GroupNotAccessible'});
      expect(setInnerPeerSpy).not.toHaveBeenCalled();

      mockApiManagerProxy.getChat.mockReset().mockReturnValue(undefined);
      mockToastNew.mockReset();
      manager.managers.appMessagesManager.reloadMessage.mockRejectedValueOnce({type: 'CHANNEL_PRIVATE'});

      await manager.openThread({peerId: -1745107036, threadId: 4295333878});
      expect(mockToastNew).toHaveBeenCalledWith({langPackKey: 'Community.GroupNotAccessible'});
      expect(setInnerPeerSpy).not.toHaveBeenCalled();
    });

    it('openComment handles getDiscussionMessage CHANNEL_PRIVATE cleanly', async() => {
      const {manager} = createImManagerHarness({
        getDiscussionMessage: vi.fn(() => Promise.reject({type: 'CHANNEL_PRIVATE'}))
      });
      const openThreadSpy = vi.spyOn(manager, 'openThread');

      await manager.openComment({peerId: -1159049615, msgId: 500, commentId: 501});

      expect(mockToastNew).toHaveBeenCalledWith({langPackKey: 'Community.GroupNotAccessible'});
      expect(openThreadSpy).not.toHaveBeenCalled();
    });

    it('setInnerPeer refuses forbidden ChatType.Discussion before creating a new Chat instance', async() => {
      mockApiManagerProxy.getChat.mockReturnValue({
        _: 'channelForbidden',
        id: 1745107036,
        pFlags: {megagroup: true}
      });
      const {manager} = createImManagerHarness();
      const createSpy = vi.spyOn(manager, 'createNewChat');

      await manager.setInnerPeer({
        peerId: -1745107036,
        type: ChatType.Discussion,
        threadId: 4295333878
      });

      expect(mockToastNew).toHaveBeenCalledWith({langPackKey: 'Community.GroupNotAccessible'});
      expect(createSpy).not.toHaveBeenCalled();
      expect(manager.chats.length).toBe(1);
    });
  });

  describe('ChatBubbles.setPeer error recovery', () => {
    it('detaches preloader and historySkeleton and unlocks animation group when setPeer fails with CHANNEL_PRIVATE on current peer', async() => {
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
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
      });
      const bubbles = Object.create(ChatBubbles.prototype);
      const container = document.createElement('div');
      const chatInner = document.createElement('div');
      const paddingTop = document.createElement('div');
      const paddingBottom = document.createElement('div');

      bubbles.setPeerTempId = 0;
      bubbles.container = container;
      bubbles.chatInner = chatInner;
      bubbles.paddingTop = paddingTop;
      bubbles.paddingBottom = paddingBottom;
      bubbles.followStack = [];
      bubbles.skippedMids = new Set();
      bubbles.dateMessages = {};
      bubbles.bubbles = {};
      bubbles.emptyPlaceholderBubble = undefined;
      bubbles.historySkeleton = undefined;
      bubbles.preloader = {detach: vi.fn(), detached: false};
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
      bubbles.managers = ((__m) => { mockBackend({files: {...__m.apiFileManager}, profile: {...__m.appProfileManager}}); return __m; })({
        apiFileManager: {setQueueId: vi.fn()},
        appProfileManager: {getParticipants: vi.fn(() => Promise.resolve({participants: []}))}
      });
      bubbles.chat = {
        peerId: -1745107036,
        type: ChatType.Discussion,
        bubbles,
        animationGroup: 'chat-test-blocked',
        isRestricted: false,
        isBroadcast: false,
        isMegagroup: true,
        isAnyGroup: true,
        isBot: false,
        isStartButtonNeeded: vi.fn(() => false),
        onChangePeer: vi.fn(),
        finishPeerChange: vi.fn(),
        revealPreparedBackground: vi.fn(),
        getMessage: vi.fn(() => undefined),
        getHistoryStorage: vi.fn(() => ({
          maxId: 0,
          history: {findSliceOffset: () => null}
        })),
        appImManager: {
          getChatSavedPosition: vi.fn(() => undefined)
        }
      };

      const channelPrivateError = {type: 'CHANNEL_PRIVATE', code: 400};
      let rejectHistory;
      const historyPromise = new Promise((_resolve, reject) => {
        rejectHistory = reject;
      });
      bubbles.getHistory1 = vi.fn(() => Promise.resolve({
        cached: false,
        promise: historyPromise,
        waitPromise: historyPromise
      }));

      const lockSpy = vi.spyOn(animationIntersector, 'lockGroup');
      const unlockSpy = vi.spyOn(animationIntersector, 'unlockGroup');

      const res = await bubbles.setPeer({
        peerId: -1745107036,
        samePeer: false,
        sameSearch: false
      });

      // Skeleton is attached while uncached history is loading
      expect(bubbles.historySkeleton).toBeDefined();
      const skeletonDetachSpy = vi.spyOn(bubbles.historySkeleton, 'detach');
      expect(lockSpy).toHaveBeenCalledWith('chat-test-blocked');

      // Now server rejects with CHANNEL_PRIVATE while user is STILL on this peer (middleware() === true)
      rejectHistory(channelPrivateError);
      await expect(res.promise).rejects.toEqual(channelPrivateError);

      expect(bubbles.preloader.detach).toHaveBeenCalledTimes(1);
      expect(skeletonDetachSpy).toHaveBeenCalledTimes(1);
      expect(bubbles.historySkeleton).toBeUndefined();
      expect(bubbles.setPeerCached).toBeUndefined();
      expect(unlockSpy).toHaveBeenCalledWith('chat-test-blocked');
      expect(bubbles.lazyLoadQueue.unlock).toHaveBeenCalledTimes(1);
    });
  });

  describe('AppImManager.setPeer recovery on blocked inner discussion chat', () => {
    it('pops failed inner ChatType.Discussion back to parent channel and shows toast when CHANNEL_PRIVATE arrives after tab activation', async() => {
      vi.useFakeTimers();
      let rejectDiscussionPromise;
      const discussionPromise = new Promise((_resolve, reject) => {
        rejectDiscussionPromise = reject;
      });
      const {manager, parentChat, makeChat} = createImManagerHarness();
      const discussionChat = makeChat(
        0,
        ChatType.Chat,
        vi.fn((opts) => {
          discussionChat.peerId = opts.peerId;
          discussionChat.type = opts.type;
          discussionChat.threadId = opts.threadId;
          return Promise.resolve({cached: false, promise: discussionPromise});
        })
      );
      discussionChat.inited = false;
      manager.chats.push(discussionChat);

      const spliceSpy = vi.spyOn(manager, 'spliceChats');
      const navRemoveSpy = vi.spyOn(appNavigationController, 'removeByType');

      await manager.setPeer({
        peerId: -1745107036,
        type: ChatType.Discussion,
        threadId: 4295333878
      });

      // Activate inner tab (simulates slow network past 60ms bgReady)
      await vi.advanceTimersByTimeAsync(80);
      expect(manager.chatsSelectTab).toHaveBeenCalledWith(discussionChat, undefined);
      expect(discussionChat.container.classList.contains('active')).toBe(true);

      // Server rejects getHistory with CHANNEL_PRIVATE
      rejectDiscussionPromise({type: 'CHANNEL_PRIVATE', code: 400});
      await flushMicrotasks();

      expect(mockToastNew).toHaveBeenCalledWith({langPackKey: 'Community.GroupNotAccessible'});
      expect(navRemoveSpy).toHaveBeenCalledWith('chat', true);
      expect(spliceSpy).toHaveBeenCalledWith(1, true, undefined);
      expect(manager.chats).toEqual([parentChat]);
      expect(parentChat.container.classList.contains('active')).toBe(true);
      expect(discussionChat.beforeDestroy).toHaveBeenCalledTimes(1);
    });

    it('cancels activation and pops inner ChatType.Discussion immediately if CHANNEL_PRIVATE rejects before tab activation', async() => {
      vi.useFakeTimers();
      const {manager, parentChat, makeChat} = createImManagerHarness();
      const discussionChat = makeChat(
        0,
        ChatType.Chat,
        vi.fn((opts) => {
          discussionChat.peerId = opts.peerId;
          discussionChat.type = opts.type;
          discussionChat.threadId = opts.threadId;
          return Promise.resolve({cached: false, promise: Promise.reject({type: 'USER_BANNED_IN_CHANNEL', code: 400})});
        })
      );
      discussionChat.inited = false;
      manager.chats.push(discussionChat);

      await manager.setPeer({
        peerId: -1745107036,
        type: ChatType.Discussion,
        threadId: 4295333878
      });
      await flushMicrotasks();
      await vi.advanceTimersByTimeAsync(200);

      expect(mockToastNew).toHaveBeenCalledWith({langPackKey: 'Community.GroupNotAccessible'});
      expect(manager.chats).toEqual([parentChat]);
      expect(parentChat.container.classList.contains('active')).toBe(true);
      expect(discussionChat.container.classList.contains('active')).toBe(false);
    });
  });
});
