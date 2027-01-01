import fs from 'node:fs';
import path from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';

const mockSidebarRight = vi.hoisted(() => ({
  toggleSidebar: vi.fn(),
  getTab: vi.fn(() => undefined),
  replaceSharedMediaTab: vi.fn(),
  sidebarEl: document.createElement('div')
}));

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
  default: mockSidebarRight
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

import mediaSizes, {ScreenSize} from '@helpers/mediaSizes';
import LruCache from '@helpers/lruCache';
import {ChatType} from '@components/chat/chatType';
import {APP_TABS, AppImManager, MAX_CACHED_CHATS} from '@lib/appImManager';

const readRepoFile = (relPath) => fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');

function createImHarness(peerId = 12345) {
  const manager = Object.create(AppImManager.prototype);
  const container = document.createElement('div');
  container.className = 'chat tabs-tab';
  const chatsContainer = document.createElement('div');
  chatsContainer.append(container);

  const chat = {
    peerId,
    type: ChatType.Chat,
    inited: !!peerId,
    container,
    sharedMediaTab: {peerId},
    bubbles: {
      lazyLoadQueue: {queueId: peerId},
      scrollable: {onScroll: vi.fn()}
    },
    topbar: {pinnedMessage: {setCorrectIndex: vi.fn()}},
    publishBackground: vi.fn(() => Promise.resolve()),
    setPeer: vi.fn(() => Promise.resolve({cached: true, promise: Promise.resolve()})),
    beforeDestroy: vi.fn(),
    destroy: vi.fn()
  };

  manager.chats = [chat];
  manager.chatsContainer = chatsContainer;
  manager.chatPositions = {};
  manager.tabId = APP_TABS.CHATLIST;
  manager.prevTab = undefined;
  manager.log = {error: vi.fn(), warn: vi.fn()};
  manager.managers = {
    apiFileManager: {setQueueId: vi.fn()},
    appPeersManager: {getPeerMigratedTo: vi.fn(() => Promise.resolve(undefined))}
  };
  manager.dispatchEvent = vi.fn();
  manager.saveChatPosition = vi.fn();
  manager.appendEmojiAnimationContainer = vi.fn();
  manager.selectTab = vi.fn((tabId) => {
    manager.tabId = tabId;
    document.body.classList.toggle('is-left-column-shown', tabId === APP_TABS.CHATLIST);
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

  return {manager, chat};
}

describe('Responsive layout fixes (floating left sidebar & narrow ShellBar)', () => {
  const origActiveScreen = mediaSizes.activeScreen;
  const origIsFloating = mediaSizes.isFloatingLeftSidebar;
  const origIsMobile = mediaSizes.isMobile;

  afterEach(() => {
    mediaSizes.activeScreen = origActiveScreen;
    mediaSizes.isFloatingLeftSidebar = origIsFloating;
    mediaSizes.isMobile = origIsMobile;
    document.body.className = '';
    document.documentElement.className = '';
    mockSidebarRight.toggleSidebar.mockReset();
    vi.restoreAllMocks();
  });

  describe('AppImManager floating-left-sidebar screen transitions & dismissal', () => {
    it('switches to APP_TABS.CHAT and clears is-left-column-shown when shrinking into floating-left-sidebar with an open chat', () => {
      const {manager} = createImHarness(4242);
      document.body.classList.add('is-left-column-shown');
      mediaSizes.activeScreen = ScreenSize.medium;
      mediaSizes.isFloatingLeftSidebar = true;

      manager.handleScreenChange(ScreenSize.large, ScreenSize.medium);

      expect(manager.selectTab).toHaveBeenCalledWith(APP_TABS.CHAT, false);
      expect(manager.tabId).toBe(APP_TABS.CHAT);
      expect(document.body.classList.contains('is-left-column-shown')).toBe(false);
      expect(manager.appendEmojiAnimationContainer).toHaveBeenCalledWith(ScreenSize.medium);
    });

    it('keeps chatlist open when entering floating-left-sidebar if no chat is open', () => {
      const {manager} = createImHarness(0);
      document.body.classList.add('is-left-column-shown');
      mediaSizes.activeScreen = ScreenSize.medium;
      mediaSizes.isFloatingLeftSidebar = true;

      manager.handleScreenChange(ScreenSize.large, ScreenSize.medium);

      expect(manager.selectTab).not.toHaveBeenCalled();
      expect(document.body.classList.contains('is-left-column-shown')).toBe(true);
    });

    it('preserves left column when settings overlay is open while entering floating-left-sidebar', () => {
      const {manager} = createImHarness(4242);
      document.body.classList.add('is-left-column-shown');
      document.documentElement.classList.add('is-ugram-settings-open');
      mediaSizes.activeScreen = ScreenSize.medium;
      mediaSizes.isFloatingLeftSidebar = true;

      manager.handleScreenChange(ScreenSize.large, ScreenSize.medium);

      expect(manager.selectTab).not.toHaveBeenCalled();
      expect(document.body.classList.contains('is-left-column-shown')).toBe(true);
    });

    it('closes simultaneous right sidebar when both sidebars are active during screen change', () => {
      const {manager} = createImHarness(4242);
      document.body.classList.add('is-left-column-shown', 'is-right-column-shown');
      mediaSizes.activeScreen = ScreenSize.medium;
      mediaSizes.isFloatingLeftSidebar = true;

      manager.handleScreenChange(ScreenSize.large, ScreenSize.medium);

      expect(mockSidebarRight.toggleSidebar).toHaveBeenCalledWith(false);
      expect(manager.selectTab).toHaveBeenCalledWith(APP_TABS.CHAT, false);
    });

    it('closes floating left sidebar when clicking backdrop overlay in floating mode, and ignores desktop clicks', () => {
      const {manager} = createImHarness(4242);
      document.body.classList.add('is-left-column-shown');

      // Desktop: no-op
      mediaSizes.activeScreen = ScreenSize.large;
      mediaSizes.isFloatingLeftSidebar = false;
      expect(manager.closeFloatingLeftSidebar()).toBe(false);
      expect(manager.selectTab).not.toHaveBeenCalled();

      // Floating left sidebar (601px–925px): dismisses cleanly
      mediaSizes.activeScreen = ScreenSize.medium;
      mediaSizes.isFloatingLeftSidebar = true;
      expect(manager.closeFloatingLeftSidebar()).toBe(true);
      expect(manager.selectTab).toHaveBeenCalledWith(APP_TABS.CHAT, undefined);
      expect(document.body.classList.contains('is-left-column-shown')).toBe(false);
    });

    it('closes floating sidebar when clicking the currently open chat, warm chat, or toggling back button', async() => {
      const {manager, chat} = createImHarness(777);
      mediaSizes.activeScreen = ScreenSize.medium;
      mediaSizes.isFloatingLeftSidebar = true;

      // Clicking the same chat while floating sidebar is shown closes the sidebar
      document.body.classList.add('is-left-column-shown');
      manager.tabId = APP_TABS.CHATLIST;
      const sameRes = await manager.setPeer({peerId: 777});
      expect(sameRes).toBe(false);
      expect(manager.selectTab).toHaveBeenLastCalledWith(APP_TABS.CHAT, undefined);
      expect(document.body.classList.contains('is-left-column-shown')).toBe(false);

      // Clicking topbar back button (setPeer({})) opens the floating sidebar
      await manager.setPeer({});
      expect(manager.selectTab).toHaveBeenLastCalledWith(APP_TABS.CHATLIST, undefined);
      expect(document.body.classList.contains('is-left-column-shown')).toBe(true);

      // Clicking a warm chat while floating sidebar is shown closes it even if tabId drifted
      const warmContainer = document.createElement('div');
      warmContainer.className = 'chat tabs-tab';
      manager.chatsContainer.append(warmContainer);
      const warmChat = {
        ...chat,
        peerId: 888,
        container: warmContainer,
        publishBackground: vi.fn(() => Promise.resolve())
      };
      manager.tabId = APP_TABS.CHAT;
      document.body.classList.add('is-left-column-shown');
      manager.activateWarmChat(warmChat, chat, true);
      expect(manager.selectTab).toHaveBeenLastCalledWith(APP_TABS.CHAT, true);
      expect(document.body.classList.contains('is-left-column-shown')).toBe(false);
    });
  });

  describe('Floating sidebar scrim, elevation, and topbar back-button SCSS contracts', () => {
    it('dims .sidebar-left-overlay beneath #column-left in floating-left-sidebar', () => {
      const leftSidebarScss = readRepoFile('src/scss/partials/_leftSidebar.scss');

      expect(leftSidebarScss).toMatch(
        /@include respond-to\(floating-left-sidebar\)[\s\S]*?z-index:\s*4;[\s\S]*?background-color:\s*var\(--surface-color\);[\s\S]*?body\.is-left-column-shown\s*&[\s\S]*?box-shadow:\s*var\(--ds-shadow-lg\);/
      );
      expect(leftSidebarScss).toMatch(
        /\.sidebar-left-overlay\s*\{[\s\S]*?z-index:\s*3;[\s\S]*?@include respond-to\(floating-left-sidebar\)\s*\{\s*html:not\(\.is-ugram-settings-open\)\s+body\.is-left-column-shown\s+&:not\(\.force-hide\)\s*\{\s*opacity:\s*1;\s*pointer-events:\s*auto;/
      );
    });

    it('keeps #column-center below overlay with visible topbar back button and elevated opaque drawer in ugram.scss', () => {
      const ugramScss = readRepoFile('src/ugram/scss/ugram.scss');
      const floatingStart = ugramScss.indexOf('@include respond-to(floating-left-sidebar)');
      const floatingEnd = ugramScss.indexOf('@include respond-to(until-floating-left-sidebar)', floatingStart);
      const floatingBlock = ugramScss.slice(floatingStart, floatingEnd);

      expect(floatingBlock).toContain('z-index: 1;');
      expect(floatingBlock).toContain('.topbar .sidebar-close-button');
      expect(floatingBlock).toContain('display: flex;');
      expect(floatingBlock).toContain('background-color: var(--ugram-shell-sidebar-background, var(--surface-color));');
      expect(floatingBlock).toContain('var(--ds-shadow-lg)');
      expect(floatingBlock).toContain('z-index: 4;');
    });
  });

  describe('Top ShellBar (.ugram-multimodal-bar) narrow-width overflow prevention', () => {
    it('ensures flex shrinking in middle/tabs, pinned right controls, and compact 860px / 640px breakpoints', () => {
      const multimodalScss = readRepoFile('src/ugram/scss/multimodal.scss');

      expect(multimodalScss).toMatch(/\.ugram-multimodal-tabs\s*\{[\s\S]*?flex:\s*0 1 auto;[\s\S]*?min-width:\s*var\(--ds-space-0\);/);
      expect(multimodalScss).toMatch(/\.ugram-multimodal-middle\s*\{[\s\S]*?flex:\s*1 1 auto;[\s\S]*?min-width:\s*var\(--ds-space-0\);[\s\S]*?overflow:\s*hidden;/);
      expect(multimodalScss).toMatch(/\.ugram-multimodal-right\s*\{[\s\S]*?flex:\s*0 0 auto;[\s\S]*?margin-inline-start:\s*auto;/);

      expect(multimodalScss).toMatch(
        /@media\s*\(max-width:\s*860px\)\s*\{[\s\S]*?\.ugram-multimodal-tab:not\(\.is-active\)\s+\.ugram-multimodal-tab__label\s*\{\s*display:\s*none;/
      );
      expect(multimodalScss).toMatch(
        /@media\s*\(max-width:\s*860px\)\s*\{[\s\S]*?\.ugram-multimodal-account-btn__label\s*\{\s*display:\s*none;/
      );
      expect(multimodalScss).toMatch(
        /@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.ugram-multimodal-bridge-btn__label\s*\{\s*display:\s*none;/
      );
    });
  });
});
