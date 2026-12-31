import fs from 'node:fs';
import path from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {
  IdleController,
  isMultimodalStateBackgrounded,
  isWindowForeground
} from '@helpers/idleController';
import {AppNotificationsManager} from '@appManagers/appNotificationsManager';
import {MessagesUpdatesMixin} from '@appManagers/messages/updatesMessages';
import {MessagesStorageAndSavingMixin} from '@appManagers/messages/storageAndSaving';
import {MessagesReadAndMentionsMixin} from '@appManagers/messages/readAndMentions';
import {BubblesPeerSetupMixin} from '@components/chat/bubbles/peerSetup';
import {ChatType} from '@components/chat/chatType';
import appTabsManager from '@appManagers/appTabsManager';
import commonStateStorage from '@lib/commonStateStorage';
import {mockBackend} from '@/tests/helpers/mockBackend';

const ACTIVITY_EVENT = IS_TOUCH_SUPPORTED ? 'touchstart' : 'mousemove';

vi.mock('@components/appNavigationController', () => ({
  default: {focus: vi.fn()}
}));
vi.mock('@components/wrappers/getPeerTitle', () => ({
  default: vi.fn(async() => 'Alice')
}));
vi.mock('@components/wrappers/messageForReply', () => ({
  default: vi.fn(async() => 'Hello')
}));
vi.mock('@components/passcodeLock/passcodeLockScreenController', () => ({
  default: {getIsLocked: () => false}
}));
vi.mock('@lib/appImManager', () => ({
  default: {
    setInnerPeer: vi.fn(),
    openStoriesForPeer: vi.fn()
  }
}));
vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    hasTabOpenFor: vi.fn(() => false),
    pushSingleManager: {
      isRegistered: vi.fn(async() => false),
      registerDevice: vi.fn(),
      unregisterDevice: vi.fn(),
      decryptPush: vi.fn()
    },
    serviceMessagePort: {invoke: vi.fn()},
    setInterval: vi.fn(),
    clearInterval: vi.fn()
  }
}));
vi.mock('@helpers/createNotificationImage', () => ({
  default: vi.fn(async() => '')
}));
vi.mock('@lib/singleInstance', () => ({
  default: {addEventListener: vi.fn()}
}));
vi.mock('@lib/webPushApiManager', () => ({
  default: {
    isAvailable: false,
    addEventListener: vi.fn(),
    setSettings: vi.fn(),
    start: vi.fn(),
    hidePushNotifications: vi.fn(),
    ignorePushByMid: vi.fn(),
    setLocalNotificationsDisabled: vi.fn()
  }
}));

const ROOT_DIR = process.cwd();
const {
  createMultimodalShell,
  MULTIMODAL_CHANNELS
} = require(path.join(ROOT_DIR, 'electron/multimodalShell.js'));

function createMockEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if(!listeners.has(type)) {
        listeners.set(type, new Set());
      }
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for(const fn of [...(listeners.get(type) || [])]) {
        fn(event);
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0;
    }
  };
}

function createFakeWindow({focused = false, hidden = false} = {}) {
  const winTarget = createMockEventTarget();
  const docTarget = createMockEventTarget();
  const state = {focused, hidden};

  const doc = {
    get hidden() {
      return state.hidden;
    },
    get visibilityState() {
      return state.hidden ? 'hidden' : 'visible';
    },
    hasFocus: () => state.focused,
    addEventListener: docTarget.addEventListener,
    removeEventListener: docTarget.removeEventListener,
    dispatch: docTarget.dispatch
  };

  return {
    state,
    document: doc,
    addEventListener: winTarget.addEventListener,
    removeEventListener: winTarget.removeEventListener,
    dispatch: winTarget.dispatch,
    listenerCount: winTarget.listenerCount
  };
}

function createFakeMultimodal(initialState = null) {
  const listeners = new Set();
  return {
    getState: vi.fn(async() => initialState),
    onStateChange: vi.fn((fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }),
    emit(state) {
      for(const fn of [...listeners]) {
        fn(state);
      }
    }
  };
}

describe('Desktop notification regressions', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('IdleController focus, visibility, and multimodal lifecycle', () => {
    it('keeps getFocusPromise pending on cold idle start and ignores mousemove on unfocused window', async() => {
      const fakeWin = createFakeWindow({focused: false, hidden: false});
      const ctrl = new IdleController({
        win: fakeWin,
        multimodal: null,
        autoBindAppWindow: false
      });

      try {
        expect(ctrl.isIdle).toBe(true);

        let resolved = false;
        ctrl.getFocusPromise().then(() => {
          resolved = true;
        });
        await Promise.resolve();
        expect(resolved).toBe(false);

        // Moving the cursor over an unfocused window must NOT wake isIdle or burn the listener
        fakeWin.dispatch(ACTIVITY_EVENT);
        await Promise.resolve();
        expect(ctrl.isIdle).toBe(true);
        expect(resolved).toBe(false);
        expect(fakeWin.listenerCount(ACTIVITY_EVENT)).toBe(1);

        // Once the window actually has focus, activity (or focus) wakes it and resolves focusPromise
        fakeWin.state.focused = true;
        fakeWin.dispatch(ACTIVITY_EVENT);
        await Promise.resolve();
        expect(ctrl.isIdle).toBe(false);
        expect(resolved).toBe(true);
        expect(fakeWin.listenerCount(ACTIVITY_EVENT)).toBe(0);

        // Blurring returns to idle and re-arms the activity listener
        fakeWin.state.focused = false;
        fakeWin.dispatch('blur');
        expect(ctrl.isIdle).toBe(true);
        expect(fakeWin.listenerCount(ACTIVITY_EVENT)).toBe(1);
      } finally {
        ctrl.dispose();
      }
    });

    it('marks idle immediately on visibilitychange hidden and pagehide, and ignores focus while hidden', () => {
      const fakeWin = createFakeWindow({focused: true, hidden: false});
      const ctrl = new IdleController({
        win: fakeWin,
        multimodal: null,
        autoBindAppWindow: false
      });

      try {
        fakeWin.dispatch('focus');
        expect(ctrl.isIdle).toBe(false);

        fakeWin.state.hidden = true;
        fakeWin.document.dispatch('visibilitychange');
        expect(ctrl.isIdle).toBe(true);

        // Spurious focus while hidden must not flip isIdle back to false
        fakeWin.dispatch('focus');
        expect(ctrl.isIdle).toBe(true);

        fakeWin.state.hidden = false;
        fakeWin.document.dispatch('visibilitychange');
        expect(ctrl.isIdle).toBe(false);

        fakeWin.dispatch('pagehide');
        expect(ctrl.isIdle).toBe(true);
      } finally {
        ctrl.dispose();
      }
    });

    it('marks idle when Electron multimodal switches tab, opens overlay, blurs, or hides window', () => {
      const fakeWin = createFakeWindow({focused: true, hidden: false});
      const multimodal = createFakeMultimodal({
        isolatedShell: true,
        activeMode: 'telegram',
        overlayVisible: false,
        windowFocused: true,
        windowVisible: true
      });
      const ctrl = new IdleController({
        win: fakeWin,
        multimodal,
        autoBindAppWindow: false
      });

      try {
        fakeWin.dispatch('focus');
        expect(ctrl.isIdle).toBe(false);

        // Switching to X tab must immediately mark Telegram idle
        multimodal.emit({
          isolatedShell: true,
          activeMode: 'x',
          overlayVisible: false,
          windowFocused: true,
          windowVisible: true
        });
        expect(ctrl.isIdle).toBe(true);

        // Focus/activity while on X tab cannot wake Telegram
        fakeWin.dispatch('focus');
        fakeWin.dispatch(ACTIVITY_EVENT);
        expect(ctrl.isIdle).toBe(true);

        // Returning to Telegram tab while focused wakes back up
        multimodal.emit({
          isolatedShell: true,
          activeMode: 'telegram',
          overlayVisible: false,
          windowFocused: true,
          windowVisible: true
        });
        expect(ctrl.isIdle).toBe(false);

        // Hiding mainWindow to tray marks idle even if DOM blur didn't fire
        multimodal.emit({
          isolatedShell: true,
          activeMode: 'telegram',
          overlayVisible: false,
          windowFocused: true,
          windowVisible: false
        });
        expect(ctrl.isIdle).toBe(true);

        // Blurring mainWindow also marks idle
        multimodal.emit({
          isolatedShell: true,
          activeMode: 'telegram',
          overlayVisible: false,
          windowFocused: false,
          windowVisible: true
        });
        expect(ctrl.isIdle).toBe(true);
      } finally {
        ctrl.dispose();
      }
    });

    it('evaluates foreground and multimodal background helper predicates accurately', () => {
      expect(isWindowForeground(null)).toBe(false);
      expect(isWindowForeground(createFakeWindow({focused: false, hidden: false}))).toBe(false);
      expect(isWindowForeground(createFakeWindow({focused: true, hidden: true}))).toBe(false);
      expect(isWindowForeground(createFakeWindow({focused: true, hidden: false}))).toBe(true);

      expect(isMultimodalStateBackgrounded(null)).toBe(false);
      expect(isMultimodalStateBackgrounded({windowFocused: false, windowVisible: true})).toBe(true);
      expect(isMultimodalStateBackgrounded({windowFocused: true, windowVisible: false})).toBe(true);
      expect(isMultimodalStateBackgrounded({isolatedShell: true, activeMode: 'whatsapp', overlayVisible: false})).toBe(true);
      expect(isMultimodalStateBackgrounded({isolatedShell: true, activeMode: 'telegram', overlayVisible: true})).toBe(true);
      expect(isMultimodalStateBackgrounded({isolatedShell: true, activeMode: 'telegram', overlayVisible: false, windowFocused: true, windowVisible: true})).toBe(false);
    });
  });

  describe('Electron multimodalShell window focus/visibility relay', () => {
    it('forwards stateChanged with windowFocused/windowVisible to the embedded Telegram view on blur/hide/focus', () => {
      const winListeners = new Map();
      let focused = true;
      let visible = true;
      const childViews = [];

      const mainWindow = {
        isDestroyed: () => false,
        isFocused: () => focused,
        isVisible: () => visible,
        getContentBounds: () => ({x: 0, y: 0, width: 1280, height: 860}),
        setTitle: vi.fn(),
        webContents: {
          isDestroyed: () => false,
          send: vi.fn(),
          on: vi.fn(),
          getURL: () => 'http://localhost:18181/shell.html',
          getTitle: () => 'Ugram'
        },
        contentView: {
          children: childViews,
          addChildView: vi.fn((v) => childViews.push(v)),
          removeChildView: vi.fn((v) => {
            const idx = childViews.indexOf(v);
            if(idx >= 0) childViews.splice(idx, 1);
          })
        },
        on: vi.fn((ev, fn) => {
          if(!winListeners.has(ev)) winListeners.set(ev, new Set());
          winListeners.get(ev).add(fn);
        }),
        removeListener: vi.fn((ev, fn) => {
          winListeners.get(ev)?.delete(fn);
        })
      };

      const createdViews = [];
      class FakeWebContentsView {
        constructor() {
          this.webContents = {
            isDestroyed: () => false,
            send: vi.fn(),
            on: vi.fn(),
            loadURL: vi.fn(() => Promise.resolve()),
            setAudioMuted: vi.fn(),
            getURL: () => 'http://localhost:18181/index.html',
            getTitle: () => 'Ugram'
          };
          this.setVisible = vi.fn();
          this.setBounds = vi.fn();
          createdViews.push(this);
        }
      }

      const shell = createMultimodalShell({
        mainWindow,
        WebContentsView: FakeWebContentsView,
        session: {defaultSession: {getUserAgent: () => 'Chrome/130'}},
        ipcMain: null,
        telegramUrl: 'http://localhost:18181/index.html',
        shellUrl: 'http://localhost:18181/shell.html'
      });

      const tgWc = createdViews[0].webContents;
      const emitWin = (ev) => {
        for(const fn of winListeners.get(ev) || []) {
          fn();
        }
      };

      focused = false;
      emitWin('blur');
      expect(tgWc.send).toHaveBeenLastCalledWith(
        MULTIMODAL_CHANNELS.stateChanged,
        expect.objectContaining({windowFocused: false, windowVisible: true})
      );

      visible = false;
      emitWin('hide');
      expect(tgWc.send).toHaveBeenLastCalledWith(
        MULTIMODAL_CHANNELS.stateChanged,
        expect.objectContaining({windowFocused: false, windowVisible: false})
      );

      visible = true;
      focused = true;
      emitWin('focus');
      expect(tgWc.send).toHaveBeenLastCalledWith(
        MULTIMODAL_CHANNELS.stateChanged,
        expect.objectContaining({windowFocused: true, windowVisible: true})
      );

      shell.destroy();
      for(const ev of ['blur', 'focus', 'hide', 'show', 'minimize', 'restore']) {
        expect(winListeners.get(ev)?.size || 0).toBe(0);
      }
    });
  });

  describe('AppNotificationsManager.getNotificationTab null-safety', () => {
    beforeEach(() => {
      appTabsManager.tabs.clear();
    });

    afterEach(() => {
      appTabsManager.tabs.clear();
    });

    it('returns the matching tab even when commonStateStorage settings is undefined', async() => {
      const source1 = {id: 'port-1'};
      const source2 = {id: 'port-2'};
      appTabsManager.tabs.set(source1, {
        source: source1,
        state: {accountNumber: 1, chatPeerIds: [100], idleStartTime: 1000}
      });
      appTabsManager.tabs.set(source2, {
        source: source2,
        state: {accountNumber: 2, chatPeerIds: [200], idleStartTime: 2000}
      });

      vi.spyOn(commonStateStorage, 'get').mockResolvedValue(undefined);

      const manager = new AppNotificationsManager();
      manager.getAccountNumber = () => 2;

      const tab = await manager.getNotificationTab(200);
      expect(tab?.source).toBe(source2);
    });

    it('filters to the matching account when settings.notifyAllAccounts is explicitly false', async() => {
      const source1 = {id: 'port-1'};
      appTabsManager.tabs.set(source1, {
        source: source1,
        state: {accountNumber: 1, chatPeerIds: [100], idleStartTime: 1000}
      });

      vi.spyOn(commonStateStorage, 'get').mockResolvedValue({notifyAllAccounts: false});

      const manager = new AppNotificationsManager();
      manager.getAccountNumber = () => 2;

      const tab = await manager.getNotificationTab(200);
      expect(tab).toBeUndefined();
    });
  });

  describe('Forum topic notifications when topic is cached but unopened', () => {
    it('recursively processes topic update, marks unread against topic cursor, and schedules notifications', () => {
      const peerId = -4410093454;
      const threadId = 4294967300;
      const msgMid = 4294973659;

      const parentDialog = {
        _: 'dialog',
        peerId,
        top_message: 4294973650,
        read_inbox_max_id: 4294973659,
        unread_count: 0,
        pFlags: {}
      };
      const topicDialog = {
        _: 'forumTopic',
        id: threadId,
        peerId,
        top_message: 4294973650,
        read_inbox_max_id: 4294973368,
        unread_count: 2,
        unread_mentions_count: 0,
        pFlags: {}
      };

      const makeHistoryStorage = () => {
        const slice = [];
        slice.isEnd = () => true;
        return {
          history: {
            first: slice,
            findSlice: () => undefined,
            unshift: (mid) => slice.unshift(mid)
          },
          count: 0,
          maxId: 0
        };
      };

      const parentHistory = makeHistoryStorage();
      const topicHistory = makeHistoryStorage();
      const storedMessages = new Map();

      const ctx = ((__m) => { mockBackend({session: {...__m.rootScope, ...__m.apiUpdatesManager, ...(__m.apiUpdatesManager?.attach ? {attachUpdates: __m.apiUpdatesManager.attach} : {}), ...(__m.apiUpdatesManager?.forceGetDifference ? {syncUpdates: __m.apiUpdatesManager.forceGetDifference} : {}), ...(__m.apiUpdatesManager?.processUpdateMessage ? {processUpdate: __m.apiUpdatesManager.processUpdateMessage} : {})}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, chats: {...__m.appChatsManager}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}, dialogs: {...__m.dialogsStorage}}); return __m; })({
        notificationsToHandle: {},
        notificationsHandlePromise: undefined,
        reloadConversationsPeers: new Map(),
        threadsStorage: {}, // topic has NOT been opened in this session!
        rootScope: {
          myId: 91118049,
          dispatchEvent: vi.fn()
        },
        appPeersManager: {
          peerId: 91118049,
          isForum: () => true,
          isBotforum: () => false,
          isChannel: () => true,
          getOutputPeer: (id) => ({_: 'peerUser', user_id: id})
        },
        appChatsManager: {
          isForum: () => true,
          isInChat: () => true
        },
        appUsersManager: {
          forceUserOnline: vi.fn()
        },
        apiUpdatesManager: {
          processLocalUpdate: vi.fn()
        },
        dialogsStorage: {
          getAnyDialog: (pid, tid) => (tid === threadId ? topicDialog : parentDialog),
          getForumTopic: (pid, tid) => (tid === threadId ? topicDialog : undefined),
          prepareDialogUnreadCountModifying: () => () => {}
        },
        getDialogOnly: () => parentDialog,
        getMessagePeer: () => peerId,
        getHistoryMessagesStorage: () => storedMessages,
        createMessageStorage: () => new Map(),
        getThreadKey: () => `${peerId}_${threadId}`,
        getHistoryStorage: (pid, tid) => (tid === threadId ? topicHistory : parentHistory),
        saveMessages: (msgs) => {
          for(const m of msgs) {
            m.mid = msgMid;
            m.peerId = peerId;
            m.fromId = 12345;
            m.pFlags ??= {};
            ctx.setMessageUnreadByDialog(m);
            storedMessages.set(m.mid, m);
          }
        },
        setMessageUnreadByDialog: MessagesStorageAndSavingMixin.prototype.setMessageUnreadByDialog,
        persistMessagesToLocalCache: vi.fn(),
        checkPendingMessage: vi.fn(),
        updateMessageRepliesIfNeeded: vi.fn(),
        updateMessageContextForInserting: vi.fn(),
        mergeReplyKeyboard: () => false,
        updateSlowModeOnNewMessage: vi.fn(),
        updateNoForwardsOnNewMessage: vi.fn(),
        handleNewMessage: vi.fn(),
        setDialogTopMessage: vi.fn((m, d) => {
          d.top_message = m.mid;
        }),
        handleNotifications: vi.fn(),
        onUpdateNewMessage: MessagesUpdatesMixin.prototype.onUpdateNewMessage
      });

      const incomingMessage = {
        _: 'message',
        id: 6363,
        peer_id: {_: 'peerChannel', channel_id: 4410093454},
        from_id: {_: 'peerUser', user_id: 12345},
        date: 1798547500,
        message: 'Hello in topic',
        pFlags: {}
      };

      ctx.onUpdateNewMessage({_: 'updateNewChannelMessage', message: incomingMessage});

      // Topic unread flag, unread_count, top_message, and notification queue must ALL be populated
      expect(incomingMessage.pFlags.unread).toBe(true);
      expect(topicDialog.unread_count).toBe(3);
      expect(topicDialog.top_message).toBe(msgMid);
      expect(ctx.notificationsToHandle[`${peerId}_${threadId}`]?.topMessage).toBe(incomingMessage);
      expect(ctx.notificationsHandlePromise).toBeDefined();
      clearTimeout(ctx.notificationsHandlePromise);
    });
  });

  describe('UiNotificationsManager authoritative unread check & error resilience', () => {
    it('uses isMessageUnread instead of stale mirrored getMessageByPeer and recovers from transient Notification errors', async() => {
      const {UiNotificationsManager} = await import('@lib/uiNotificationsManager');
      const webPushApiManager = (await import('@lib/webPushApiManager')).default;

      // Authoritative worker helper verifies live worker unread flag
      const workerMsg = {mid: 55, peerId: 123, pFlags: {unread: true}};
      const workerCtx = {getMessageByPeer: () => workerMsg};
      expect(MessagesReadAndMentionsMixin.prototype.isMessageUnread.call(workerCtx, 123, 55)).toBe(true);
      delete workerMsg.pFlags.unread;
      expect(MessagesReadAndMentionsMixin.prototype.isMessageUnread.call(workerCtx, 123, 55)).toBe(false);

      // Verify UiNotificationsManager.buildNotification honors isMessageUnread even when mirrored getMessageByPeer is stale
      const manager = new UiNotificationsManager();
      manager.stopped = false;
      manager.notificationsUiSupport = true;
      manager.notificationsShown = {};
      manager.notificationIndex = 0;
      manager.soundsPlayed = {};
      manager.appSettings = {notifications: {desktop: true, sound: false, volume: 0, novibrate: true}};
      manager.log = Object.assign(vi.fn(), {warn: vi.fn(), error: vi.fn()});
      manager.addPendingNotification = vi.fn();
      manager.toggleToggler = vi.fn();
      manager.finishNotification = vi.fn(async() => true);

      const isMessageUnread = vi.fn(async() => true);
      const staleGetMessageByPeer = vi.fn(async() => ({_: 'message', peerId: 123, mid: 55, pFlags: {}}));

      manager.accounts = new Map([[1, {
        backend: {
          peers: {
            getPeerString: vi.fn(async() => 'u123'),
            isForum: vi.fn(async() => false)
          },
          messages: {
            isMessageUnread,
            getMessageByPeer: staleGetMessageByPeer
          }
        }
      }]]);

      await manager.buildNotification({
        message: {_: 'message', peerId: 123, fromId: 123, mid: 55, message: 'hi', pFlags: {unread: true}},
        fwdCount: 0,
        peerTypeNotifySettings: {show_previews: true},
        isOtherTabActive: true,
        accountNumber: 1
      });

      expect(isMessageUnread).toHaveBeenCalledWith(123, 55);
      expect(staleGetMessageByPeer).not.toHaveBeenCalled();
      expect(manager.finishNotification).toHaveBeenCalledOnce();

      // Verify transient Notification constructor error does NOT permanently disable notificationsUiSupport
      const origNotification = window.Notification;
      const setDisabledSpy = vi.spyOn(webPushApiManager, 'setLocalNotificationsDisabled').mockImplementation(() => {});
      let attempts = 0;
      class FlakyNotification {
        static permission = 'granted';
        constructor(title, options) {
          attempts += 1;
          if(attempts === 1) {
            throw new Error('transient notification error');
          }
          this.title = title;
          this.options = options;
          this.close = vi.fn();
        }
      }
      window.Notification = FlakyNotification;

      try {
        await manager.notify({title: 'Alice', message: 'First', tag: 'u123'}, {accountNumber: 1});
        expect(manager.notificationsUiSupport).toBe(true);
        expect(setDisabledSpy).not.toHaveBeenCalled();

        const ok = await manager.notify({title: 'Alice', message: 'Second', tag: 'u123'}, {accountNumber: 1});
        expect(ok).toBe(true);
        expect(attempts).toBe(2);
      } finally {
        window.Notification = origNotification;
      }
    });
  });

  describe('AppImManager notificationBuild guard and Bubbles onScrolledAllDown idle guard', () => {
    it('guards notificationBuild by current account and live foreground state', () => {
      const source = fs.readFileSync(path.join(ROOT_DIR, 'src/lib/appImManager.js'), 'utf8');
      expect(source).toContain('accountNumber === getCurrentAccount()');
      expect(source).toContain('!idleController.isIdle');
      expect(source).toContain('!document.hidden');
      expect(source).toContain('document.hasFocus()');
    });

    it('defers onScrolledAllDown readHistory while idleController is idle until focus', async() => {
      const idleController = (await import('@helpers/idleController')).default;
      const origIdle = idleController._isIdle;
      const origPromise = idleController.focusPromise;
      const origResolve = idleController.focusResolve;

      let resolveFocus;
      idleController._isIdle = true;
      idleController.focusPromise = new Promise((resolve) => {
        resolveFocus = resolve;
      });
      idleController.focusResolve = resolveFocus;

      try {
        const readHistory = vi.fn();
        const bubbles = {
          chat: {
            isPreview: false,
            type: ChatType.Chat,
            peerId: 555,
            threadId: undefined,
            monoforumThreadId: undefined,
            getHistoryMaxId: () => 999
          },
          managers: ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
            appMessagesManager: {readHistory}
          }),
          getMiddleware: () => () => true,
          onScrolledAllDown: BubblesPeerSetupMixin.onScrolledAllDown
        };

        bubbles.onScrolledAllDown();
        await Promise.resolve();
        expect(readHistory).not.toHaveBeenCalled();

        resolveFocus();
        await Promise.resolve();
        await Promise.resolve();
        expect(readHistory).toHaveBeenCalledWith({
          peerId: 555,
          maxId: 999,
          threadId: undefined,
          monoforumThreadId: undefined,
          force: true
        });
      } finally {
        idleController._isIdle = origIdle;
        idleController.focusPromise = origPromise;
        idleController.focusResolve = origResolve;
      }
    });

    it('skips 1s title-blink interval when idle has zero pending notifications or on desktop multimodal', async() => {
      const {UiNotificationsManager} = await import('@lib/uiNotificationsManager');
      const apiManagerProxy = (await import('@lib/apiManagerProxy')).default;
      const setIntervalSpy = vi.spyOn(apiManagerProxy, 'setInterval').mockResolvedValue(42);
      const clearIntervalSpy = vi.spyOn(apiManagerProxy, 'clearInterval').mockResolvedValue(undefined);
      const prevMultimodal = window.electronHelpers?.multimodal;
      const manager = new UiNotificationsManager();
      manager.construct();
      try {
        // Zero pending notifications while idle -> zero 1s SharedWorker interval
        manager.getNotificationsCountForAllAccountsForTitle = vi.fn().mockResolvedValue(0);
        await manager.toggleToggler(true);
        expect(setIntervalSpy).not.toHaveBeenCalled();

        // Desktop multimodal with pending notifications -> updates title once with zero 1s interval
        window.electronHelpers = {
          ...(window.electronHelpers || {}),
          multimodal: {focusWorkspace: vi.fn()}
        };
        manager.getNotificationsCountForAllAccountsForTitle = vi.fn().mockResolvedValue(3);
        await manager.toggleToggler(true);
        expect(setIntervalSpy).not.toHaveBeenCalled();
        expect(manager.titleChanged).toBe(true);
      } finally {
        manager.titleMiddlewareHelper.clean();
        setIntervalSpy.mockRestore();
        clearIntervalSpy.mockRestore();
        if(window.electronHelpers) {
          window.electronHelpers.multimodal = prevMultimodal;
        }
      }
    });
  });
});
