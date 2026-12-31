import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import multimodalController, {
  buildShareIntentUrl,
  composeShareText,
  normalizeSharePayload
} from '@/ugram/multimodal/controller';
import {
  dataUrlToFile,
  extractTelegramMessageShare,
  receiveShareInTelegram,
  setTelegramBridgeServices,
  shareTelegramMessageTo
} from '@/ugram/multimodal/telegramBridge';
import {
  addTelegramAccount,
  listTelegramAccounts,
  setTelegramAccountsServices,
  switchTelegramAccount
} from '@/ugram/multimodal/telegramAccounts';
import {
  destroyMultiModalShell,
  initMultiModalShell
} from '@/ugram/multimodal/shellBar';
import {resizeObserverInstances} from './mocks/resizeObserver';
import {mockBackend} from '@/tests/helpers/mockBackend';

class MockBroadcastChannel {
  static instances = [];

  constructor(name) {
    this.name = name;
    this.onmessage = null;
    this.closed = false;
    MockBroadcastChannel.instances.push(this);
  }

  postMessage(data) {
    for(const peer of MockBroadcastChannel.instances) {
      if(peer !== this && !peer.closed && peer.name === this.name && typeof peer.onmessage === 'function') {
        peer.onmessage({data});
      }
    }
  }

  close() {
    this.closed = true;
    const idx = MockBroadcastChannel.instances.indexOf(this);
    if(idx !== -1) MockBroadcastChannel.instances.splice(idx, 1);
  }
}

describe('ugram multimodal shell & bridge', () => {
  const originalOpen = window.open;
  const originalBroadcastChannel = globalThis.BroadcastChannel;

  beforeEach(() => {
    MockBroadcastChannel.instances = [];
    resizeObserverInstances.length = 0;
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
    window.open = vi.fn(() => ({focus: vi.fn()}));
    delete window.electronHelpers;
    delete window.appImManager;
    delete window.rootScope;

    document.documentElement.className = '';
    document.body.innerHTML = `
      <div class="whole page-chats" id="page-chats">
        <div id="column-left">
          <div class="main-search-sidebar-header">
            <div id="ugram-window-controls" class="ugram-window-controls" hidden>
              <button data-ugram-window-action="minimize"></button>
              <button data-ugram-window-action="maximize"></button>
              <button data-ugram-window-action="close"></button>
            </div>
          </div>
        </div>
      </div>
    `;
    destroyMultiModalShell();
    multimodalController.resetForTests();
    setTelegramBridgeServices(null);
    setTelegramAccountsServices(null);
  });

  afterEach(() => {
    destroyMultiModalShell();
    multimodalController.resetForTests();
    setTelegramBridgeServices(null);
    setTelegramAccountsServices(null);
    window.open = originalOpen;
    if(originalBroadcastChannel) {
      vi.stubGlobal('BroadcastChannel', originalBroadcastChannel);
    } else {
      delete globalThis.BroadcastChannel;
    }
    delete window.electronHelpers;
  });

  it('normalizes share payloads and builds intent URLs cleanly', () => {
    expect(composeShareText('Hello', 'https://example.com')).toBe('Hello\nhttps://example.com');
    expect(composeShareText('See https://example.com now', 'https://example.com')).toBe('See https://example.com now');

    const normalized = normalizeSharePayload({
      source: 'telegram',
      target: 'x',
      text: '  Launch day!  ',
      url: ' https://ugram.dev '
    });
    expect(normalized.id).toMatch(/^share_/);
    expect(normalized.kind).toBe('text');
    expect(normalized.text).toBe('Launch day!');
    expect(normalized.url).toBe('https://ugram.dev');

    expect(buildShareIntentUrl('x', {text: 'Hi', url: 'https://ugram.dev'}))
      .toBe('https://x.com/intent/post?text=Hi&url=https%3A%2F%2Fugram.dev');
    expect(buildShareIntentUrl('whatsapp', {text: 'Hi', url: 'https://ugram.dev'}))
      .toBe('https://wa.me/?text=Hi%0Ahttps%3A%2F%2Fugram.dev');
    expect(buildShareIntentUrl('reddit', {title: 'Ugram Release', url: 'https://ugram.dev'}))
      .toBe('https://www.reddit.com/submit?url=https%3A%2F%2Fugram.dev&title=Ugram+Release');
    expect(buildShareIntentUrl('reddit', {text: 'Discussion body'}))
      .toBe('https://www.reddit.com/submit?text=Discussion+body');
  });

  it('switches modes in Web mode, responds to keyboard shortcuts, and toggles Bridge drawer', async() => {
    initMultiModalShell();
    await multimodalController.init();

    expect(document.documentElement.classList.contains('is-ugram-multimodal')).toBe(true);
    const bar = document.getElementById('ugram-multimodal-bar');
    const pageChats = document.getElementById('page-chats');
    expect(bar).toBeTruthy();
    expect(document.body.firstElementChild).toBe(bar);

    // Ctrl+2 switches to X
    window.dispatchEvent(new KeyboardEvent('keydown', {key: '2', ctrlKey: true, bubbles: true, cancelable: true}));
    await Promise.resolve();
    expect(multimodalController.getState().activeMode).toBe('x');
    expect(document.documentElement.classList.contains('ugram-mode-external-active')).toBe(true);
    expect(pageChats.getAttribute('aria-hidden')).toBe('true');
    const viewport = document.getElementById('ugram-service-viewport');
    expect(viewport.hidden).toBe(false);
    expect(viewport.textContent).toContain('X Companion Workspace');

    // Ctrl+3 switches to WhatsApp
    window.dispatchEvent(new KeyboardEvent('keydown', {key: '3', ctrlKey: true, bubbles: true, cancelable: true}));
    await Promise.resolve();
    expect(multimodalController.getState().activeMode).toBe('whatsapp');
    expect(viewport.textContent).toContain('WhatsApp Companion Workspace');

    // Ctrl+4 switches to Reddit
    window.dispatchEvent(new KeyboardEvent('keydown', {key: '4', ctrlKey: true, bubbles: true, cancelable: true}));
    await Promise.resolve();
    expect(multimodalController.getState().activeMode).toBe('reddit');
    expect(viewport.textContent).toContain('Reddit Companion Workspace');

    // Ctrl+Shift+B toggles Bridge drawer
    window.dispatchEvent(new KeyboardEvent('keydown', {key: 'B', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true}));
    await Promise.resolve();
    expect(multimodalController.getState().bridgeOpen).toBe(true);
    expect(document.getElementById('ugram-bridge-drawer').hidden).toBe(false);

    // Ctrl+1 returns to Telegram and preserves #page-chats
    window.dispatchEvent(new KeyboardEvent('keydown', {key: '1', ctrlKey: true, bubbles: true, cancelable: true}));
    await Promise.resolve();
    expect(multimodalController.getState().activeMode).toBe('telegram');
    expect(viewport.hidden).toBe(true);
    expect(pageChats.hasAttribute('aria-hidden')).toBe(false);
  });

  it('syncs with Electron multimodal & bridge APIs, forwards ResizeObserver bounds, and toggles overlay', async() => {
    let stateChangeCb = null;
    let incomingCb = null;
    const mmApi = {
      getState: vi.fn().mockResolvedValue({
        activeMode: 'telegram',
        overlayVisible: false,
        views: {
          telegram: {url: 'https://web.telegram.org/k/', title: 'Telegram', unreadCount: 2, loading: false, canGoBack: false, canGoForward: false},
          x: {url: 'https://x.com/home', title: 'X', unreadCount: 5, loading: false, canGoBack: true, canGoForward: false},
          whatsapp: {url: 'https://web.whatsapp.com/', title: 'WhatsApp', unreadCount: 1, loading: false, canGoBack: false, canGoForward: false},
          reddit: {url: 'https://www.reddit.com/', title: 'Reddit', unreadCount: 3, loading: false, canGoBack: false, canGoForward: false}
        }
      }),
      switchMode: vi.fn(async(mode) => ({activeMode: mode})),
      setBounds: vi.fn(),
      setOverlayVisible: vi.fn(),
      navigate: vi.fn(),
      reload: vi.fn(),
      goBack: vi.fn(),
      goForward: vi.fn(),
      openExternalView: vi.fn(),
      onStateChange: vi.fn((cb) => {
        stateChangeCb = cb;
        return vi.fn();
      })
    };
    const bridgeApi = {
      share: vi.fn(async(payload) => payload),
      getHistory: vi.fn().mockResolvedValue([]),
      clearHistory: vi.fn(),
      deliver: vi.fn().mockResolvedValue({ok: true}),
      onIncoming: vi.fn((cb) => {
        incomingCb = cb;
        return vi.fn();
      }),
      onUpdate: vi.fn(() => vi.fn())
    };
    window.electronHelpers = {
      openExternal: vi.fn(),
      windowControls: {
        platform: 'linux',
        isCustomWindow: true,
        close: vi.fn(),
        minimize: vi.fn(),
        toggleMaximize: vi.fn()
      },
      multimodal: mmApi,
      bridge: bridgeApi
    };

    document.documentElement.classList.add('is-ugram-electron-custom-shell');
    initMultiModalShell();
    await multimodalController.init();

    // Adopted custom window controls into shell bar slot
    const slot = document.getElementById('ugram-multimodal-window-controls-slot');
    const controls = document.getElementById('ugram-window-controls');
    expect(controls.parentElement).toBe(slot);

    // Unread badges reflect remote state
    const xTabBadge = document.querySelector('[data-ugram-mode="x"] .ugram-multimodal-tab__badge');
    expect(xTabBadge.hidden).toBe(false);
    expect(xTabBadge.textContent).toBe('5');

    const redditTabBadge = document.querySelector('[data-ugram-mode="reddit"] .ugram-multimodal-tab__badge');
    expect(redditTabBadge.hidden).toBe(false);
    expect(redditTabBadge.textContent).toBe('3');

    // Switch to X -> overlay toggles when Bridge drawer opens/closes
    await multimodalController.switchMode('x');
    expect(mmApi.switchMode).toHaveBeenCalledWith('x');

    // Trigger ResizeObserver -> forwards rounded rect to setBounds
    const viewport = document.getElementById('ugram-service-viewport');
    viewport.getBoundingClientRect = () => ({left: 0, top: 38.4, width: 1200.2, height: 761.8});
    const lastRo = resizeObserverInstances[resizeObserverInstances.length - 1];
    lastRo.callback();
    expect(mmApi.setBounds).toHaveBeenCalledWith({x: 0, y: 38, width: 1200, height: 762});

    multimodalController.openBridge();
    expect(mmApi.setOverlayVisible).toHaveBeenCalledWith(true);

    multimodalController.closeBridge();
    expect(mmApi.setOverlayVisible).toHaveBeenCalledWith(false);

    // Remote state updates propagate
    stateChangeCb({activeMode: 'whatsapp'});
    expect(multimodalController.getState().activeMode).toBe('whatsapp');
    expect(incomingCb).toBeTypeOf('function');
  });

  it('extracts Telegram messages (including media fallback) and delivers shares back to Telegram', async() => {
    const setInputValue = vi.fn();
    const setInnerPeer = vi.fn().mockResolvedValue(undefined);
    const sendText = vi.fn().mockResolvedValue(undefined);
    const createPopup = vi.fn();
    const showSharingPicker2Popup = vi.fn().mockResolvedValue({peerId: 4242, threadId: 7});

    setTelegramBridgeServices({
      getSharingPicker: async() => showSharingPicker2Popup,
      getAppImManager: async() => ({
        chat: {
          peerId: 1001,
          input: {setInputValue}
        },
        setInnerPeer
      }),
      getPopupDeps: async() => ({
        PopupElement: {createPopup},
        PopupNewMedia: class MockPopupNewMedia {},
        MEDIA_MIME_TYPES_SUPPORTED: new Set(['image/png']),
        getFileMimeType: (f) => f.type,
        isConvertibleMov: () => false
      }),
      getAppDownloadManager: async() => ({
        downloadMedia: vi.fn().mockRejectedValue(new Error('not cached'))
      }),
      getChoosePhotoSize: async() => () => ({type: 'x'}),
      getRootScope: async() => ({
        managers: ((__m) => { mockBackend({peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
          appPeersManager: {
            getPeer: vi.fn().mockResolvedValue({first_name: 'Alice', last_name: 'Dev'})
          },
          appMessagesManager: {
            sendText
          }
        })
      })
    });

    const extracted = await extractTelegramMessageShare({
      peerId: 99,
      message: {
        id: 123,
        message: 'Check out ugram.dev',
        entities: [{_: 'messageEntityUrl', offset: 10, length: 9}],
        media: {_: 'messageMediaPhoto', photo: {id: 55, sizes: [{type: 'x'}]}}
      }
    });
    expect(extracted.text).toBe('Check out ugram.dev');
    expect(extracted.url).toBe('https://ugram.dev');
    expect(extracted.author).toBe('Alice Dev');
    expect(extracted.files).toEqual([]);

    // Share from Telegram to X and Reddit
    const shared = await shareTelegramMessageTo('x', {
      peerId: 99,
      selectedText: 'Selected quote',
      linkUrl: 'https://t.me/ugram/1'
    });
    expect(shared.source).toBe('telegram');
    expect(shared.target).toBe('x');
    expect(shared.text).toBe('Selected quote');

    const sharedReddit = await shareTelegramMessageTo('reddit', {
      peerId: 99,
      selectedText: 'Reddit thread quote',
      linkUrl: 'https://t.me/ugram/2'
    });
    expect(sharedReddit.source).toBe('telegram');
    expect(sharedReddit.target).toBe('reddit');
    expect(sharedReddit.text).toBe('Reddit thread quote');

    // Deliver into active Telegram chat
    const activeRes = await receiveShareInTelegram({text: 'From X', url: 'https://x.com/post/1'}, {delivery: 'active-chat'});
    expect(activeRes.delivered).toBe(true);
    expect(setInputValue).toHaveBeenCalledWith('From X\nhttps://x.com/post/1', false, true);

    // Deliver with files through peer picker -> opens PopupNewMedia
    const pngDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=';
    const fileObj = dataUrlToFile({name: 'pixel.png', mime: 'image/png', dataUrl: pngDataUrl});
    expect(fileObj).toBeInstanceOf(File);
    expect(fileObj.name).toBe('pixel.png');

    const pickerRes = await receiveShareInTelegram({
      text: 'Shared photo',
      files: [{name: 'pixel.png', mime: 'image/png', dataUrl: pngDataUrl}]
    });
    expect(pickerRes.delivered).toBe(true);
    expect(pickerRes.mode).toBe('media-popup');
    expect(showSharingPicker2Popup).toHaveBeenCalledOnce();
    expect(setInnerPeer).toHaveBeenCalledWith({
      peerId: 4242,
      threadId: 7,
      monoforumThreadId: undefined,
      text: 'Shared photo'
    });
    expect(createPopup).toHaveBeenCalledOnce();

    // Programmatic peerId with autoSend
    const sentRes = await receiveShareInTelegram({text: 'Auto hello'}, {peerId: 777, autoSend: true});
    expect(sentRes.mode).toBe('sent');
    expect(sendText).toHaveBeenCalledWith({peerId: 777, text: 'Auto hello', threadId: undefined});
  });

  it('renders Bridge drawer actions, composer, and remains HMR-idempotent across module copies', async() => {
    initMultiModalShell();
    await multimodalController.init();
    multimodalController.openBridge();

    const drawer = document.getElementById('ugram-bridge-drawer');
    const textarea = drawer.querySelector('[data-bridge-field="text"]');
    const urlInput = drawer.querySelector('[data-bridge-field="url"]');
    textarea.value = 'Cross-platform note';
    urlInput.value = 'https://example.org';

    expect(drawer.querySelector('[data-bridge-send="reddit"]')).toBeTruthy();

    drawer.querySelector('[data-bridge-send="whatsapp"]').click();
    await Promise.resolve();
    await Promise.resolve();

    expect(multimodalController.getState().bridgeHistory.length).toBe(1);
    expect(drawer.querySelectorAll('.ugram-bridge-card').length).toBe(1);
    expect(drawer.querySelector('[data-bridge-deliver="reddit"]')?.textContent).toBe('→ Reddit');
    expect(window.open).toHaveBeenCalled();

    // Re-init (simulating HMR) must not duplicate DOM or lose bridgeHistory
    const hotControllerMod = await import('@/ugram/multimodal/controller?hmr=1');
    const hotShellMod = await import('@/ugram/multimodal/shellBar?hmr=1');
    hotShellMod.initMultiModalShell();

    expect(document.querySelectorAll('#ugram-multimodal-bar').length).toBe(1);
    expect(document.querySelectorAll('#ugram-bridge-drawer').length).toBe(1);
    expect(hotControllerMod.multimodalController.getState().bridgeHistory.length).toBe(1);
  });

  it('guards unchanged external state, skips Bridge feed rebuild while closed, and coalesces ResizeObserver bounds via rAF', async() => {
    let stateChangeCb = null;
    const mmApi = {
      getState: vi.fn().mockResolvedValue({
        activeMode: 'telegram',
        overlayVisible: false,
        views: {
          telegram: {url: 'https://web.telegram.org/k/', title: 'Telegram', unreadCount: 0, loading: false, canGoBack: false, canGoForward: false},
          x: {url: 'https://x.com/home', title: 'X', unreadCount: 0, loading: false, canGoBack: false, canGoForward: false},
          whatsapp: {url: 'https://web.whatsapp.com/', title: 'WhatsApp', unreadCount: 0, loading: false, canGoBack: false, canGoForward: false},
          reddit: {url: 'https://www.reddit.com/', title: 'Reddit', unreadCount: 0, loading: false, canGoBack: false, canGoForward: false}
        }
      }),
      switchMode: vi.fn(async(mode) => ({activeMode: mode})),
      setBounds: vi.fn(),
      setOverlayVisible: vi.fn(),
      onStateChange: vi.fn((cb) => {
        stateChangeCb = cb;
        return vi.fn();
      })
    };
    window.electronHelpers = {multimodal: mmApi};

    initMultiModalShell();
    await multimodalController.init();

    // 1. Shallow-equality guard on applyExternalState
    const listener = vi.fn();
    const unsub = multimodalController.subscribe(listener);
    stateChangeCb({
      activeMode: 'telegram',
      overlayVisible: false,
      views: {
        telegram: {url: 'https://web.telegram.org/k/', title: 'Telegram', unreadCount: 0, loading: false, canGoBack: false, canGoForward: false}
      }
    });
    expect(listener).not.toHaveBeenCalled();
    stateChangeCb({
      views: {
        x: {unreadCount: 4}
      }
    });
    expect(listener).toHaveBeenCalledTimes(1);
    unsub();

    // 2. Closed Bridge drawer does not render or rebuild feed DOM on state updates
    const feedList = document.querySelector('#ugram-bridge-drawer .ugram-bridge-feed');
    expect(feedList.children.length).toBe(0);
    multimodalController.showToast('Quiet notification', 'info', 0);
    await nextTick();
    expect(feedList.children.length).toBe(0);

    // Opening drawer renders feed once; closing & reopening with unchanged history preserves DOM without rebuilding
    multimodalController.openBridge();
    await nextTick();
    const initialFeedNode = feedList.firstElementChild;
    expect(initialFeedNode).toBeTruthy();
    multimodalController.closeBridge();
    await nextTick();
    multimodalController.openBridge();
    await nextTick();
    expect(feedList.firstElementChild).toBe(initialFeedNode);

    // 3. ResizeObserver callbacks within a single frame coalesce via requestAnimationFrame
    await multimodalController.switchMode('x');
    mmApi.setBounds.mockClear();
    const rafQueue = [];
    const origRaf = window.requestAnimationFrame;
    const origCancelRaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = vi.fn((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    window.cancelAnimationFrame = vi.fn();

    try {
      const viewport = document.getElementById('ugram-service-viewport');
      const lastRo = resizeObserverInstances[resizeObserverInstances.length - 1];
      let width = 1000;
      viewport.getBoundingClientRect = () => ({left: 0, top: 38, width, height: 700});

      // Leading edge fires once
      lastRo.callback();
      expect(mmApi.setBounds).toHaveBeenCalledTimes(1);
      expect(mmApi.setBounds).toHaveBeenLastCalledWith({x: 0, y: 38, width: 1000, height: 700});

      // Rapid resize events inside the same frame are coalesced
      width = 1010;
      lastRo.callback();
      width = 1020;
      lastRo.callback();
      width = 1050;
      lastRo.callback();
      expect(mmApi.setBounds).toHaveBeenCalledTimes(1);

      // Trailing frame flushes latest dimensions once
      while(rafQueue.length) {
        rafQueue.shift()(16);
      }
      expect(mmApi.setBounds).toHaveBeenCalledTimes(2);
      expect(mmApi.setBounds).toHaveBeenLastCalledWith({x: 0, y: 38, width: 1050, height: 700});
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCancelRaf;
    }
  });

  it('supports multi-account switcher UI, inline rename, add/switch/remove, and overlay z-order toggling', async() => {
    const mmApi = {
      getState: vi.fn().mockResolvedValue({
        activeMode: 'whatsapp',
        overlayVisible: false,
        views: {
          telegram: {url: 'https://web.telegram.org/k/', title: 'Telegram', unreadCount: 0, loading: false, canGoBack: false, canGoForward: false},
          x: {url: 'https://x.com/home', title: 'X', unreadCount: 0, loading: false, canGoBack: false, canGoForward: false, activeAccountId: 'default', accounts: [{id: 'default', label: 'Account 1', unreadCount: 0, active: true}]},
          whatsapp: {url: 'https://web.whatsapp.com/', title: 'WhatsApp', unreadCount: 3, loading: false, canGoBack: false, canGoForward: false, activeAccountId: 'default', accounts: [{id: 'default', label: 'Account 1', unreadCount: 3, active: true}]},
          reddit: {url: 'https://www.reddit.com/', title: 'Reddit', unreadCount: 0, loading: false, canGoBack: false, canGoForward: false, activeAccountId: 'default', accounts: [{id: 'default', label: 'Account 1', unreadCount: 0, active: true}]}
        }
      }),
      switchMode: vi.fn(async(mode) => ({activeMode: mode})),
      setBounds: vi.fn(),
      setOverlayVisible: vi.fn(),
      addAccount: vi.fn(async(mode, opts) => ({
        account: {id: 'acc-2', label: opts?.label || 'Account 2', unreadCount: 0, active: true},
        views: {
          [mode]: {
            activeAccountId: 'acc-2',
            accounts: [
              {id: 'default', label: 'Account 1', unreadCount: 3, active: false},
              {id: 'acc-2', label: opts?.label || 'Account 2', unreadCount: 0, active: true}
            ]
          }
        }
      })),
      switchAccount: vi.fn(async(mode, accountId) => ({
        account: {id: accountId, label: accountId === 'default' ? 'Account 1' : 'Account 2', active: true},
        views: {
          [mode]: {
            activeAccountId: accountId,
            accounts: [
              {id: 'default', label: 'Account 1', unreadCount: 3, active: accountId === 'default'},
              {id: 'acc-2', label: 'Account 2', unreadCount: 0, active: accountId === 'acc-2'}
            ]
          }
        }
      })),
      renameAccount: vi.fn(async(mode, accountId, label) => ({
        account: {id: accountId, label, active: true},
        views: {
          [mode]: {
            activeAccountId: accountId,
            accounts: [
              {id: 'default', label: 'Account 1', unreadCount: 3, active: false},
              {id: 'acc-2', label, unreadCount: 0, active: true}
            ]
          }
        }
      })),
      removeAccount: vi.fn(async(mode, accountId) => ({
        removedAccountId: accountId,
        views: {
          [mode]: {
            activeAccountId: 'default',
            accounts: [{id: 'default', label: 'Account 1', unreadCount: 3, active: true}]
          }
        }
      })),
      onStateChange: vi.fn(() => vi.fn())
    };
    window.electronHelpers = {multimodal: mmApi};

    initMultiModalShell();
    await multimodalController.init();

    const switcherBtn = document.getElementById('ugram-account-switcher-btn');
    const menu = document.getElementById('ugram-account-menu');
    expect(switcherBtn).toBeTruthy();
    expect(menu.hidden).toBe(true);

    // Opening Account Switcher dropdown sets overlayVisible=true so it stays above native WebContentsView
    switcherBtn.click();
    await nextTick();
    expect(menu.hidden).toBe(false);
    expect(mmApi.setOverlayVisible).toHaveBeenCalledWith(true);

    // Click "+ Add Account"
    menu.querySelector('[data-account-action="add"]').click();
    await Promise.resolve();
    await Promise.resolve();
    await nextTick();
    expect(mmApi.addAccount).toHaveBeenCalledWith('whatsapp', {});
    expect(menu.hidden).toBe(true);
    expect(mmApi.setOverlayVisible).toHaveBeenLastCalledWith(false);
    expect(switcherBtn.querySelector('.ugram-multimodal-account-btn__label').textContent).toBe('Account 2');
    expect(switcherBtn.querySelector('.ugram-multimodal-account-btn__count').textContent).toBe('2');

    // Reopen menu, trigger inline rename on acc-2, submit form
    switcherBtn.click();
    await nextTick();
    menu.querySelector('[data-account-action="rename"][data-account-id="acc-2"]').click();
    await nextTick();
    const renameInput = menu.querySelector('[data-account-rename-input="acc-2"]');
    expect(renameInput).toBeTruthy();
    renameInput.value = 'Work WA';
    renameInput.closest('form').dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    await Promise.resolve();
    await Promise.resolve();
    await nextTick();
    expect(mmApi.renameAccount).toHaveBeenCalledWith('whatsapp', 'acc-2', 'Work WA');
    expect(switcherBtn.querySelector('.ugram-multimodal-account-btn__label').textContent).toBe('Work WA');

    // Remove non-default account (default account has no remove button)
    expect(menu.querySelector('[data-account-action="remove"][data-account-id="default"]')).toBeNull();
    menu.querySelector('[data-account-action="remove"][data-account-id="acc-2"]').click();
    await Promise.resolve();
    await Promise.resolve();
    await nextTick();
    expect(mmApi.removeAccount).toHaveBeenCalledWith('whatsapp', 'acc-2');
    expect(switcherBtn.querySelector('.ugram-multimodal-account-btn__label').textContent).toBe('Account 1');
    expect(switcherBtn.querySelector('.ugram-multimodal-account-btn__count').hidden).toBe(true);
  });

  it('integrates Telegram built-in multi-account into the unified top-bar Account Switcher', async() => {
    const changeAccountSpy = vi.fn();
    let currentAccount = 1;
    let hasSomeonePremium = false;
    const storedAccounts = {
      1: {userId: 1001},
      2: {userId: 2002},
      3: {},
      4: {}
    };

    setTelegramAccountsServices({
      getAccountController: async() => ({
        get: vi.fn(async(n) => storedAccounts[n] || {})
      }),
      getCurrentAccount: async() => currentAccount,
      changeAccount: changeAccountSpy,
      getConstants: async() => ({MAX_ACCOUNTS_FREE: 3, MAX_ACCOUNTS_PREMIUM: 4, MAX_ACCOUNTS: 4}),
      getRootScope: async() => ({
        managers: ((__m) => { mockBackend({users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({
          appUsersManager: {
            getSelf: vi.fn(async() => ({id: 1001, first_name: 'Alice', username: 'alice'})),
            getUser: vi.fn(async(uid) => (uid === 2002 ? {id: 2002, first_name: 'Work', last_name: 'TG', username: 'worktg'} : null))
          }
        })
      }),
      getApiManagerProxy: async() => ({
        hasSomeonePremium: vi.fn(async() => hasSomeonePremium),
        getUser: vi.fn(() => null)
      }),
      getCreateProxiedManagersForAccount: async() => () => (((__m) => { mockBackend({users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({
        appUsersManager: {
          getSelf: vi.fn(async() => ({id: 2002, first_name: 'Work', last_name: 'TG', username: 'worktg'}))
        }
      })),
      getUiNotificationsManager: async() => ({
        getNotificationsCountForAllAccounts: vi.fn(async() => ({1: 0, 2: 7}))
      })
    });

    // Direct adapter checks
    const summary = await listTelegramAccounts();
    expect(summary.activeAccountId).toBe('1');
    expect(summary.canAddAccount).toBe(true);
    expect(summary.maxAccounts).toBe(3);
    expect(summary.accounts).toEqual([
      {
        id: '1',
        accountNumber: 1,
        label: 'Alice',
        subtitle: '@alice',
        active: true,
        created: true,
        unreadCount: 0,
        isDefault: true,
        removable: false,
        renamable: false
      },
      {
        id: '2',
        accountNumber: 2,
        label: 'Work TG',
        subtitle: '@worktg',
        active: false,
        created: true,
        unreadCount: 7,
        isDefault: false,
        removable: false,
        renamable: false
      }
    ]);

    // Switching to already active account is a no-op
    const noopSwitch = await switchTelegramAccount(1);
    expect(noopSwitch.switched).toBe(false);
    expect(changeAccountSpy).not.toHaveBeenCalled();

    // Mount shell bar on Telegram tab
    initMultiModalShell();
    await multimodalController.init();
    await multimodalController.refreshTelegramAccounts();

    expect(multimodalController.getState().activeMode).toBe('telegram');
    const switcherBtn = document.getElementById('ugram-account-switcher-btn');
    const menu = document.getElementById('ugram-account-menu');
    expect(switcherBtn).toBeTruthy();
    expect(switcherBtn.closest('[hidden]')).toBeNull();
    expect(switcherBtn.querySelector('.ugram-multimodal-account-btn__label').textContent).toBe('Alice');
    expect(switcherBtn.querySelector('.ugram-multimodal-account-btn__count').hidden).toBe(false);
    expect(switcherBtn.querySelector('.ugram-multimodal-account-btn__count').textContent).toBe('2');

    // Open menu on Telegram tab
    switcherBtn.click();
    await nextTick();
    expect(menu.hidden).toBe(false);
    expect(menu.querySelector('.ugram-account-menu__title').textContent).toBe('Telegram Accounts');
    expect(menu.querySelectorAll('.ugram-account-item')).toHaveLength(2);
    expect(menu.querySelector('.ugram-account-item__subtitle').textContent).toBe('@alice');
    expect(menu.querySelector('[data-account-action="rename"]')).toBeNull();
    expect(menu.querySelector('[data-account-action="remove"]')).toBeNull();
    expect(menu.querySelector('.ugram-account-menu__footer').hidden).toBe(false);

    // 1-click switch to account 2 delegates to changeAccount(2)
    menu.querySelector('[data-account-action="switch"][data-account-id="2"]').click();
    await vi.waitFor(() => {
      expect(changeAccountSpy).toHaveBeenCalledWith(2, false, false);
    });
    await nextTick();
    expect(menu.hidden).toBe(true);

    // Click "+ Add Account" opens next unused slot (3)
    changeAccountSpy.mockClear();
    switcherBtn.click();
    await nextTick();
    menu.querySelector('[data-account-action="add"]').click();
    await vi.waitFor(() => {
      expect(changeAccountSpy).toHaveBeenCalledWith(3, false, false);
    });

    // Reach free account limit (3 signed-in, no premium) -> footer hidden, addAccount rejects
    storedAccounts[3] = {userId: 3003};
    await multimodalController.refreshTelegramAccounts();
    expect(multimodalController.listAccounts('telegram').canAddAccount).toBe(false);
    switcherBtn.click();
    await nextTick();
    expect(menu.querySelector('.ugram-account-menu__footer').hidden).toBe(true);
    await expect(addTelegramAccount()).rejects.toThrow('Maximum free Telegram accounts (3) reached');

    // With Premium -> slot 4 becomes available
    hasSomeonePremium = true;
    changeAccountSpy.mockClear();
    await multimodalController.refreshTelegramAccounts();
    await nextTick();
    expect(multimodalController.listAccounts('telegram').maxAccounts).toBe(4);
    expect(multimodalController.listAccounts('telegram').canAddAccount).toBe(true);
    expect(menu.querySelector('.ugram-account-menu__footer').hidden).toBe(false);
    const added4 = await multimodalController.addAccount('telegram');
    expect(added4.accountNumber).toBe(4);
    expect(changeAccountSpy).toHaveBeenCalledWith(4, false, false);
  });

  it('skips mounting duplicate shell bar inside embedded Telegram view while still wiring incoming share delivery', async() => {
    const mmApi = {
      isEmbeddedTelegramView: true,
      getState: vi.fn().mockResolvedValue({activeMode: 'telegram', overlayVisible: false, isolatedShell: true}),
      switchMode: vi.fn(),
      setBounds: vi.fn(),
      setOverlayVisible: vi.fn(),
      onStateChange: vi.fn(() => vi.fn())
    };
    window.electronHelpers = {multimodal: mmApi};

    const setInputValue = vi.fn();
    setTelegramBridgeServices({
      getAppImManager: async() => ({
        chat: {peerId: 9001, input: {setInputValue}}
      })
    });

    const handle = initMultiModalShell();
    await Promise.resolve();
    await Promise.resolve();

    expect(handle.embedded).toBe(true);
    expect(document.getElementById('ugram-multimodal-bar')).toBeNull();
    expect(document.documentElement.classList.contains('is-ugram-multimodal')).toBe(false);

    // Incoming share forwarded from isolated shellHost over BroadcastChannel still delivers into Telegram
    const senderChannel = new MockBroadcastChannel('ugram-multimodal-bridge');
    senderChannel.postMessage({
      type: 'deliver-telegram',
      item: {
        id: 'share-from-shell',
        source: 'x',
        target: 'telegram',
        text: 'Bridged from shell host',
        _deliveryOptions: {delivery: 'active-chat'}
      }
    });
    await vi.waitFor(() => {
      expect(setInputValue).toHaveBeenCalledWith('Bridged from shell host', false, true);
    });
    senderChannel.close();
  });

  it('toggles overlay visibility on Telegram mode and forwards bounds in isolated shellHost mode', async() => {
    const mmApi = {
      isEmbeddedTelegramView: false,
      getState: vi.fn().mockResolvedValue({
        activeMode: 'telegram',
        overlayVisible: false,
        isolatedShell: true,
        views: {
          telegram: {url: 'http://localhost:18180/', title: 'Telegram', unreadCount: 0, loading: false, canGoBack: false, canGoForward: false}
        }
      }),
      switchMode: vi.fn(async(mode) => ({activeMode: mode, isolatedShell: true})),
      setBounds: vi.fn(),
      setOverlayVisible: vi.fn(),
      onStateChange: vi.fn(() => vi.fn())
    };
    window.electronHelpers = {multimodal: mmApi};

    initMultiModalShell({shellHost: true});
    await multimodalController.init({shellHost: true});

    const viewport = document.getElementById('ugram-service-viewport');
    expect(viewport.hidden).toBe(false);
    expect(viewport.dataset.mode).toBe('telegram');

    viewport.getBoundingClientRect = () => ({left: 0, top: 38, width: 1280, height: 822});
    const lastRo = resizeObserverInstances[resizeObserverInstances.length - 1];
    lastRo.callback();
    expect(mmApi.setBounds).toHaveBeenCalledWith({x: 0, y: 38, width: 1280, height: 822});

    // Opening Bridge drawer on Telegram tab hides Telegram WebContentsView via setOverlayVisible(true)
    multimodalController.openBridge();
    expect(mmApi.setOverlayVisible).toHaveBeenCalledWith(true);
    multimodalController.closeBridge();
    expect(mmApi.setOverlayVisible).toHaveBeenLastCalledWith(false);

    // Opening Account menu on Telegram tab also sets overlayVisible(true) when native popover is unavailable
    multimodalController.openAccountMenu();
    expect(mmApi.setOverlayVisible).toHaveBeenLastCalledWith(true);
    multimodalController.closeAccountMenu();
    expect(mmApi.setOverlayVisible).toHaveBeenLastCalledWith(false);
  });

  it('uses floating native account popover without hiding active workspace when setAccountPopover is supported', async() => {
    let stateChangeCb = null;
    const mmApi = {
      isEmbeddedTelegramView: false,
      getState: vi.fn().mockResolvedValue({
        activeMode: 'telegram',
        overlayVisible: false,
        accountPopoverOpen: false,
        isolatedShell: true,
        views: {
          telegram: {url: 'http://localhost:18181/', title: 'Telegram', unreadCount: 0, loading: false, canGoBack: false, canGoForward: false}
        }
      }),
      switchMode: vi.fn(async(mode) => ({activeMode: mode, isolatedShell: true})),
      setBounds: vi.fn(),
      setOverlayVisible: vi.fn(),
      setDrawerInset: vi.fn(),
      setAccountPopover: vi.fn(async(opts) => ({accountPopoverOpen: Boolean(opts?.open)})),
      onStateChange: vi.fn((cb) => {
        stateChangeCb = cb;
        return vi.fn();
      })
    };
    window.electronHelpers = {multimodal: mmApi};

    initMultiModalShell({shellHost: true});
    await multimodalController.init({shellHost: true});

    // Inline #ugram-account-menu is omitted when native popover is active
    expect(document.getElementById('ugram-account-menu')).toBeNull();

    const switcherBtn = document.getElementById('ugram-account-switcher-btn');
    switcherBtn.getBoundingClientRect = () => ({left: 260, top: 6, right: 300, bottom: 32, width: 40, height: 26});
    switcherBtn.click();
    await nextTick();

    expect(mmApi.setAccountPopover).toHaveBeenCalledWith(expect.objectContaining({
      open: true,
      x: 248,
      y: 32
    }));
    // Must NEVER hide the underlying workspace view!
    expect(mmApi.setOverlayVisible).not.toHaveBeenCalledWith(true);
    expect(multimodalController.getState().overlayVisible).toBe(false);
    expect(multimodalController.getState().accountMenuOpen).toBe(true);

    // Remote state close (e.g. clicking inside Telegram view) syncs accountMenuOpen=false
    stateChangeCb({accountPopoverOpen: false});
    await nextTick();
    expect(multimodalController.getState().accountMenuOpen).toBe(false);
    expect(switcherBtn.getAttribute('aria-expanded')).toBe('false');
  });
});
