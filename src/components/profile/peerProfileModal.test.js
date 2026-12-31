import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';

const state = vi.hoisted(() => {
  if(typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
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
  const listeners = new Map();
  const eventSource = {
    addEventListener(name, listener) {
      const entries = listeners.get(name) || [];
      entries.push(listener);
      listeners.set(name, entries);
    },
    removeEventListener(name, listener) {
      const entries = listeners.get(name) || [];
      listeners.set(name, entries.filter((entry) => entry !== listener));
    },
    emit(name, value) {
      (listeners.get(name) || []).slice().forEach((listener) => listener(value));
    },
    dispatchEventSingle(name, value) {
      this.emit(name, value);
    },
    getPremium: () => false,
    premium: false,
    managers: undefined,
    myId: {toString: () => 'u99'}
  };
  const managers = {
    appGiftsManager: {getPinnedGifts: vi.fn(async() => [])},
    appMessagesManager: {
      togglePeerMute: vi.fn(),
      getSearchCounters: vi.fn(async() => [
        {filter: {_: 'inputMessagesFilterPhotos'}, count: 7},
        {filter: {_: 'inputMessagesFilterVideo'}, count: 1386},
        {filter: {_: 'inputMessagesFilterDocument'}, count: 17},
        {filter: {_: 'inputMessagesFilterMusic'}, count: 13},
        {filter: {_: 'inputMessagesFilterUrl'}, count: 1382},
        {filter: {_: 'inputMessagesFilterRoundVoice'}, count: 4},
        {filter: {_: 'inputMessagesFilterGif'}, count: 9}
      ])
    },
    appNotificationsManager: {isPeerLocalMuted: vi.fn(async() => false)},
    appPeersManager: {
      isContact: vi.fn(async(peerId) => peerId?.toUserId?.() === 102 || peerId?.toUserId?.() === 7),
      isForum: vi.fn(async() => false)
    },
    appPrivacyManager: {
      getContentSettings: vi.fn(async() => ({pFlags: {}}))
    },
    appProfileManager: {getProfileByPeerId: vi.fn(async() => undefined)},
    appStoriesManager: {getPeerStories: vi.fn(async() => ({max_read_id: 0, stories: []}))},
    appTranslationsManager: {togglePeerTranslations: vi.fn()},
    appUsersManager: {
      addContact: vi.fn(),
      isBot: vi.fn(async() => false),
      toggleBlock: vi.fn()
    },
    rootScope: {
      getPremium: vi.fn(async() => false)
    }
  };
  eventSource.managers = managers;
  return {
    eventSource,
    managers,
    overlayRoot: undefined,
    escapeHandlers: []
  };
});

const mocks = vi.hoisted(() => ({
  copyTextToClipboard: vi.fn(),
  toastNew: vi.fn(),
  openEditPeerModal: vi.fn(),
  openEditContactModal: vi.fn(),
  openAvatarPhotoViewer: vi.fn(),
  openPinnedGiftViewer: vi.fn(),
  setInnerPeer: vi.fn(),
  callUser: vi.fn(),
  openDeleteDialog: vi.fn(),
  openPeerProfileModalSpy: vi.fn()
}));

vi.mock('@backend', () => ({
  default: {
    bots: {},
    session: {getPremium: vi.fn(async() => false)},
    privacy: {getContentSettings: vi.fn(async() => ({pFlags: {}}))},
    payments: state.managers.appGiftsManager,
    messages: state.managers.appMessagesManager,
    account: state.managers.appNotificationsManager,
    peers: state.managers.appPeersManager,
    profile: state.managers.appProfileManager,
    stories: state.managers.appStoriesManager,
    users: state.managers.appUsersManager,
    chats: state.managers.appChatsManager || {}
  }
}));
vi.mock('@lib/rootScope', () => ({default: state.eventSource}));
vi.mock('@lib/apiManagerProxy', () => ({default: {getPeer: () => undefined}}));
vi.mock('@stores/peers', () => ({
  getPeer: () => undefined,
  getPeerAccessor: () => Object.assign(() => undefined, {subscribe: () => () => {}})
}));
vi.mock('@stores/fullPeers', () => ({
  getCachedFullPeer: () => undefined,
  getFullPeerAccessor: () => Object.assign(() => undefined, {subscribe: () => () => {}})
}));
vi.mock('@stores/communities', () => ({communitiesStore: {getCommunityFulls: () => ({})}}));
vi.mock('@helpers/clipboard', () => ({copyTextToClipboard: mocks.copyTextToClipboard}));
vi.mock('@components/toast', () => ({toastNew: mocks.toastNew}));
vi.mock('@helpers/appWindow', async(importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getOverlayRoot: () => state.overlayRoot || document.body
  };
});
vi.mock('@helpers/overlayCounter', () => ({
  default: {isOverlayActive: false}
}));
vi.mock('@components/appNavigationController', () => ({
  default: {
    registerEscapeHandler: vi.fn((handler) => {
      state.escapeHandlers.push(handler);
      return () => {
        state.escapeHandlers = state.escapeHandlers.filter((entry) => entry !== handler);
      };
    })
  }
}));
vi.mock('@components/popups/myQrCode', () => ({default: vi.fn()}));
vi.mock('@components/sidebarRight/getAppSidebarRight', () => ({
  getAppSidebarRight: () => undefined,
  setAppSidebarRight: () => {}
}));

import PeerProfileModal from './PeerProfileModal.vue';
import {createPeerProfileController} from './peerProfileController';
import {
  createPeerProfileModalActions,
  openPeerProfileModal,
  openSharedMediaInSidebar
} from './peerProfileModalMount';
import {RIGHT_COLUMN_ACTIVE_CLASSNAME} from '@components/sidebarRight';
import ChatTopbar from '@components/chat/topbar';
import {ChatType} from '@components/chat/chatType';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import I18n from '@lib/langPack';
import langPack from '@/lang';

function makeUserPeerId(id = 7) {
  return {
    isAnyChat: () => false,
    isUser: () => true,
    toString: () => `u${id}`,
    toUserId: () => id
  };
}

function makeChatPeerId(id = 555) {
  return {
    isAnyChat: () => true,
    isUser: () => false,
    toChatId: () => id,
    toString: () => `-${id}`
  };
}

function createFakeAvatarController(peerId) {
  const snap = {
    color: 'blue',
    error: undefined,
    forum: false,
    hasPhoto: false,
    icon: undefined,
    imageError: false,
    imageUrl: undefined,
    initials: 'UN',
    label: 'Profile',
    loading: false,
    monoforum: false,
    peerId,
    size: 136,
    subscribed: false,
    videoError: undefined,
    videoStartTs: 0,
    videoUrl: undefined
  };
  return {
    dispose() {},
    getSnapshot: () => snap,
    imageFailed() {},
    refresh: async() => undefined,
    subscribe(listener) {
      listener(snap);
      return () => {};
    },
    update: async() => undefined,
    videoFailed() {}
  };
}

function createMockSidebar({peerId, threadId, isShown = false} = {}) {
  const searchSuper = {
    mediaTabs: [
      {type: 'media', inputFilter: 'inputMessagesFilterPhotoVideo'},
      {type: 'files', inputFilter: 'inputMessagesFilterDocument'},
      {type: 'links', inputFilter: 'inputMessagesFilterUrl'},
      {type: 'music', inputFilter: 'inputMessagesFilterMusic'},
      {type: 'voice', inputFilter: 'inputMessagesFilterRoundVoice'},
      {type: 'groups'},
      {type: 'stories'}
    ],
    mediaCounters: {photos: 7, videos: 1386, gifs: 9},
    counters: {files: 17, music: 13, links: 1382, voice: 4},
    selectTab: vi.fn(),
    onMediaFilterChange: vi.fn(),
    setMediaInputFilter: vi.fn(async() => undefined),
    scrollToStart: vi.fn()
  };
  const sharedMediaTab = {
    peerId,
    threadId,
    searchSuper,
    setPeer: vi.fn((nextPeerId, nextThreadId) => {
      sharedMediaTab.peerId = nextPeerId;
      sharedMediaTab.threadId = nextThreadId;
    }),
    fillProfileElements: vi.fn(async() => vi.fn()),
    loadSidebarMedia: vi.fn(async() => undefined),
    setSearchTab: vi.fn(),
    open: vi.fn(async() => {
      if(!sidebar.historyTabIds.includes(sharedMediaTab)) {
        sidebar.historyTabIds.push(sharedMediaTab);
      }
    }),
    scrollable: {
      container: document.createElement('div'),
      scrollIntoViewNew: vi.fn()
    }
  };
  const createdTabs = [];
  const sidebar = {
    _isShown: isShown,
    get isShown() {
      return this._isShown;
    },
    historyTabIds: [],
    sharedMediaTab,
    createdTabs,
    createSharedMediaTab: vi.fn(() => {
      const next = {
        ...sharedMediaTab,
        peerId: undefined,
        threadId: undefined,
        setPeer: vi.fn((p, t) => {
          next.peerId = p;
          next.threadId = t;
        }),
        open: vi.fn(async() => {
          sidebar.historyTabIds.push(next);
        })
      };
      return next;
    }),
    replaceSharedMediaTab: vi.fn((tab) => {
      sidebar.sharedMediaTab = tab;
    }),
    closeTabsUntilTab: vi.fn(async(target) => {
      const idx = sidebar.historyTabIds.indexOf(target);
      if(idx !== -1) {
        sidebar.historyTabIds.splice(idx + 1);
      }
    }),
    createTab: vi.fn((TabCtor) => {
      const instance = {
        ctor: TabCtor,
        open: vi.fn(async(arg) => {
          instance.openArg = arg;
          sidebar.historyTabIds.push(instance);
        })
      };
      createdTabs.push(instance);
      return instance;
    }),
    toggleSidebar: vi.fn((enable) => {
      const next = enable === undefined ? !sidebar._isShown : !!enable;
      sidebar._isShown = next;
      document.body.classList.toggle(RIGHT_COLUMN_ACTIVE_CLASSNAME, next);
      state.eventSource.dispatchEventSingle('right_sidebar_toggle', next);
      return Promise.resolve();
    })
  };
  document.body.classList.toggle(RIGHT_COLUMN_ACTIVE_CLASSNAME, isShown);
  return sidebar;
}

describe('PeerProfileModal & modal-by-default topbar behavior', () => {
  const activeHandles = [];
  const activeHosts = [];

  beforeEach(() => {
    vi.clearAllMocks();
    state.escapeHandlers.length = 0;
    document.body.classList.remove(RIGHT_COLUMN_ACTIVE_CLASSNAME);
    state.overlayRoot = document.createElement('div');
    document.body.append(state.overlayRoot);
    activeHosts.push(state.overlayRoot);
  });

  afterEach(() => {
    while(activeHandles.length) {
      activeHandles.pop()?.close?.();
    }
    while(activeHosts.length) {
      activeHosts.pop()?.remove();
    }
    state.overlayRoot = undefined;
    document.body.classList.remove(RIGHT_COLUMN_ACTIVE_CLASSNAME);
  });

  it('compiles PeerProfileModal.vue as Pure Vapor Pug without redundant vapor attribute or VDOM globals', () => {
    const filePath = resolve('src/components/profile/PeerProfileModal.vue');
    const source = readFileSync(filePath, 'utf8');
    const {descriptor, errors} = parse(source, {filename: filePath});

    expect(errors).toEqual([]);
    expect(Boolean(descriptor.scriptSetup)).toBe(true);
    expect(source).not.toMatch(/<script[^>]*\bvapor\b/);
    expect(descriptor.template?.lang).toBe('pug');
    expect(descriptor.template.content).not.toMatch(/\$slots\b|\$attrs\b|\$emit\s*\(/);

    const script = compileScript(descriptor, {id: filePath, vapor: true});
    const template = compileTemplate({
      filename: filePath,
      id: filePath,
      preprocessLang: descriptor.template.lang,
      source: descriptor.template.content,
      vapor: true
    });
    expect(script.content).toContain('__vapor: true');
    expect(template.errors).toEqual([]);
    expect(template.code).toContain('export function render');
  });

  it('omits the visible modal header bar while keeping accessible dialog labels and modal layout class for Channel, Group, User, Bot, and Topic', async() => {
    const cases = [
      {
        peerId: makeChatPeerId(100),
        peer: {_: 'channel', id: 100, title: 'News', pFlags: {broadcast: true, creator: true}},
        fullPeer: {_: 'channelFull', participants_count: 250},
        expectedTitleKey: 'Profile.Info.Channel',
        expectedTitle: 'Channel Info',
        expectEditable: true
      },
      {
        peerId: makeChatPeerId(101),
        peer: {_: 'channel', id: 101, title: 'Team', pFlags: {megagroup: true}},
        fullPeer: {_: 'channelFull', participants_count: 15},
        expectedTitleKey: 'Profile.Info.Group',
        expectedTitle: 'Group Info',
        expectEditable: false
      },
      {
        peerId: makeUserPeerId(102),
        peer: {_: 'user', id: 102, first_name: 'Alice', pFlags: {}},
        fullPeer: {_: 'userFull'},
        expectedTitleKey: 'Profile.Info.User',
        expectedTitle: 'User Info',
        expectEditable: true
      },
      {
        peerId: makeUserPeerId(103),
        peer: {_: 'user', id: 103, first_name: 'HelperBot', pFlags: {bot: true}},
        fullPeer: {_: 'userFull'},
        expectedTitleKey: 'Profile.Info.Bot',
        expectedTitle: 'Bot Info',
        expectEditable: false
      },
      {
        peerId: makeChatPeerId(104),
        threadId: 55,
        peer: {_: 'channel', id: 104, title: 'Forum', pFlags: {megagroup: true, forum: true}},
        fullPeer: {_: 'channelFull', participants_count: 30},
        expectedTitleKey: 'Profile.Info.Topic',
        expectedTitle: 'Topic Info',
        expectEditable: false
      }
    ];

    for(const item of cases) {
      expect(langPack[item.expectedTitleKey]).toBe(item.expectedTitle);
      const onClose = vi.fn();
      const controller = createPeerProfileController({
        actions: {edit: vi.fn(), manage: vi.fn()},
        peerId: item.peerId,
        threadId: item.threadId
      }, {
        eventSource: state.eventSource,
        fullPeer: item.fullPeer,
        fullPeerAccessor: Object.assign(() => item.fullPeer, {subscribe: () => () => {}}),
        managers: state.managers,
        myId: state.eventSource.myId,
        peer: item.peer,
        peerAccessor: Object.assign(() => item.peer, {subscribe: () => () => {}})
      });

      const host = document.createElement('div');
      document.body.append(host);
      activeHosts.push(host);
      const mount = mountVueRegion({
        component: PeerProfileModal,
        mode: VueRegionMode.PURE_VAPOR,
        target: host,
        props: {
          avatarControllerFactory: () => createFakeAvatarController(item.peerId),
          controller,
          middleware: () => true,
          onClose
        }
      });

      await controller.refresh();
      await nextTick();

      expect(host.querySelector('.peer-profile-modal-header')).toBeNull();
      expect(host.querySelector('[data-testid="peer-profile-modal-title"]')).toBeNull();
      expect(host.querySelector('[data-testid="peer-profile-modal"]')?.getAttribute('aria-label')).toBe(
        I18n.format(item.expectedTitleKey, true)
      );
      expect(Boolean(host.querySelector('[data-testid="peer-profile-modal-edit"]'))).toBe(item.expectEditable);
      expect(host.querySelector('[data-testid="peer-profile"]')?.classList.contains('is-modal')).toBe(true);

      mount.unmount();
    }
  });

  it('wires Edit, Shared Media counter rows, Members, Admins, Avatar, Discussion, Message, Leave, Copy, and Close in openPeerProfileModal', async() => {
    const channelPeerId = makeChatPeerId(555);
    const channelPeer = {
      _: 'channel',
      id: 555,
      title: 'Broadcast News',
      pFlags: {broadcast: true, creator: true}
    };
    const channelFull = {
      _: 'channelFull',
      about: 'Channel bio text',
      admins_count: 3,
      linked_chat_id: {toPeerId: () => -777},
      participants_count: 420
    };
    const sidebar = createMockSidebar({peerId: channelPeerId, isShown: false});
    const FakeMembersTab = class FakeMembersTab {};
    const FakeAdminsTab = class FakeAdminsTab {};

    const deps = {
      getAppImManager: async() => ({
        setInnerPeer: mocks.setInnerPeer,
        callUser: mocks.callUser
      }),
      openEditPeerModal: mocks.openEditPeerModal,
      openEditContactModal: mocks.openEditContactModal,
      openAvatarPhotoViewer: mocks.openAvatarPhotoViewer,
      openPinnedGiftViewer: mocks.openPinnedGiftViewer,
      getChatManagementTabs: async() => ({
        AppChatMembersTab: FakeMembersTab,
        AppChatAdministratorsTab: FakeAdminsTab
      }),
      openDeleteDialog: mocks.openDeleteDialog
    };

    const mountChannelModal = async() => {
      const handle = openPeerProfileModal({
        peerId: channelPeerId,
        sidebar,
        managers: state.managers,
        avatarControllerFactory: () => createFakeAvatarController(channelPeerId),
        dependencies: {
          eventSource: state.eventSource,
          fullPeer: channelFull,
          fullPeerAccessor: Object.assign(() => channelFull, {subscribe: () => () => {}}),
          managers: state.managers,
          myId: state.eventSource.myId,
          peer: channelPeer,
          peerAccessor: Object.assign(() => channelPeer, {subscribe: () => () => {}})
        },
        deps
      });
      activeHandles.push(handle);
      await nextTick();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await nextTick();
      return handle;
    };

    // 1. Clicking Edit pencil button closes modal and opens openEditPeerModal
    await mountChannelModal();
    const editBtn = state.overlayRoot.querySelector('[data-testid="peer-profile-modal-edit"]');
    expect(editBtn).toBeTruthy();
    editBtn.click();
    await nextTick();
    expect(state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]')).toBeNull();
    expect(mocks.openEditPeerModal).toHaveBeenCalledWith({chatId: 555, slider: sidebar});

    // 2. Clicking Shared Media Photos row closes modal and opens AppSharedMediaTab on media + Photos filter
    await mountChannelModal();
    const photosRow = state.overlayRoot.querySelector('[data-shared-media-row="photos"]');
    expect(photosRow).toBeTruthy();
    photosRow.click();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]')).toBeNull();
    expect(sidebar.toggleSidebar).toHaveBeenCalledWith(true);
    expect(sidebar.sharedMediaTab.searchSuper.selectTab).toHaveBeenCalledWith(0);
    expect(sidebar.sharedMediaTab.searchSuper.onMediaFilterChange).toHaveBeenCalledWith('inputMessagesFilterPhotos');
    expect(sidebar.sharedMediaTab.searchSuper.setMediaInputFilter).toHaveBeenCalledWith('inputMessagesFilterPhotos');
    expect(sidebar.sharedMediaTab.searchSuper.scrollToStart).toHaveBeenCalled();

    // 3. Clicking Subscribers row closes modal and opens AppChatMembersTab in right sidebar
    await mountChannelModal();
    const membersRow = state.overlayRoot.querySelector('[data-testid="peer-profile-members"]');
    expect(membersRow).toBeTruthy();
    membersRow.click();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]')).toBeNull();
    expect(sidebar.createTab).toHaveBeenCalledWith(FakeMembersTab);
    expect(sidebar.createdTabs.at(-1).openArg).toBe(555);
    expect(sidebar.toggleSidebar).toHaveBeenCalledWith(true);

    // 4. Clicking Administrators row closes modal and opens AppChatAdministratorsTab in right sidebar
    await mountChannelModal();
    const adminsRow = state.overlayRoot.querySelector('[data-testid="peer-profile-admins"]');
    expect(adminsRow).toBeTruthy();
    adminsRow.click();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]')).toBeNull();
    expect(sidebar.createTab).toHaveBeenCalledWith(FakeAdminsTab);
    expect(sidebar.createdTabs.at(-1).openArg).toEqual({chatId: 555});

    // 5. Clicking Avatar opens openAvatarPhotoViewer without closing modal
    await mountChannelModal();
    const avatarEl = state.overlayRoot.querySelector('.profile-avatar-button .profile-avatar');
    expect(avatarEl?.style.getPropertyValue('--size')).toBe('136px');
    expect(avatarEl?.style.getPropertyValue('--multiplier')).toBe(String(54 / 136));
    state.overlayRoot.querySelector('.profile-avatar-button').click();
    await nextTick();
    expect(mocks.openAvatarPhotoViewer).toHaveBeenCalledWith({peerId: channelPeerId});
    expect(state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]')).toBeTruthy();

    // 6. Clicking Close button closes modal
    state.overlayRoot.querySelector('[data-testid="peer-profile-modal-close"]').click();
    await nextTick();
    expect(state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]')).toBeNull();

    // 7. Clicking Backdrop closes modal, and Escape closes modal
    await mountChannelModal();
    state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]').click();
    await nextTick();
    expect(state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]')).toBeNull();

    await mountChannelModal();
    state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]').dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})
    );
    await nextTick();
    expect(state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]')).toBeNull();
  });

  it('wires user edit, personal channel, discussion, message, leave, and copy actions via createPeerProfileModalActions', async() => {
    const userPeerId = makeUserPeerId(42);
    const close = vi.fn();
    const sidebar = createMockSidebar({peerId: userPeerId});
    const actions = createPeerProfileModalActions({
      peerId: userPeerId,
      close,
      sidebar,
      managers: state.managers,
      deps: {
        getAppImManager: async() => ({
          setInnerPeer: mocks.setInnerPeer,
          callUser: mocks.callUser
        }),
        openEditContactModal: mocks.openEditContactModal,
        openDeleteDialog: mocks.openDeleteDialog
      }
    });

    await actions.edit();
    expect(close).toHaveBeenCalledTimes(1);
    expect(mocks.openEditContactModal).toHaveBeenCalledWith({peerId: userPeerId});

    await actions.openPersonalChannel({peerId: -888});
    expect(mocks.setInnerPeer).toHaveBeenCalledWith({peerId: -888});

    await actions.openDiscussion(undefined, {fullPeer: {linked_chat_id: 999}});
    expect(mocks.setInnerPeer).toHaveBeenCalledWith({peerId: -999});

    await actions.message();
    expect(mocks.setInnerPeer).toHaveBeenCalledWith({peerId: userPeerId});

    actions.copy('hello bio');
    expect(mocks.copyTextToClipboard).toHaveBeenCalledWith('hello bio');
    expect(mocks.toastNew).toHaveBeenCalledWith({langPackKey: 'TextCopied'});

    const chatPeerId = makeChatPeerId(321);
    const chatActions = createPeerProfileModalActions({
      peerId: chatPeerId,
      close,
      sidebar,
      managers: state.managers,
      deps: {openDeleteDialog: mocks.openDeleteDialog}
    });
    await chatActions.leaveChat();
    expect(mocks.openDeleteDialog).toHaveBeenCalledWith(chatPeerId);
  });

  it('opens a new AppSharedMediaTab when sidebar is showing a different peer in openSharedMediaInSidebar', async() => {
    const otherPeerId = makeUserPeerId(77);
    const sidebar = createMockSidebar({peerId: makeUserPeerId(11), isShown: false});
    const tabsContainer = document.createElement('div');
    sidebar.tabsContainer = tabsContainer;
    const createdContainer = document.createElement('div');
    const origCreate = sidebar.createSharedMediaTab;
    sidebar.createSharedMediaTab = vi.fn(() => {
      const tab = origCreate();
      tab.container = createdContainer;
      tab.searchSuper.toggleContainerHidden = vi.fn();
      return tab;
    });

    await openSharedMediaInSidebar({
      sidebar,
      peerId: otherPeerId,
      mediaTab: 'groups'
    });

    expect(sidebar.createSharedMediaTab).toHaveBeenCalledOnce();
    expect(createdContainer.parentElement).toBe(tabsContainer);
    expect(sidebar.toggleSidebar).toHaveBeenCalledWith(true);
    expect(sidebar.sharedMediaTab.searchSuper.toggleContainerHidden).toHaveBeenCalledWith(false);
    expect(sidebar.sharedMediaTab.searchSuper.selectTab).toHaveBeenCalledWith(5);
  });

  it('renders the topbar right-sidebar toggle button next to btnMore, syncs .is-active, and uses modal-by-default on profile click', async() => {
    const peerId = makeUserPeerId(7);
    const sidebar = createMockSidebar({peerId, isShown: false});
    const chat = {
      peerId,
      threadId: undefined,
      monoforumThreadId: undefined,
      type: ChatType.Chat,
      isPreview: false,
      sharedMediaTab: sidebar.sharedMediaTab,
      canManageAutoDelete: vi.fn(async() => false),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      appImManager: {setPeerStatus: vi.fn()},
      bubbles: {getMiddleware: () => () => true},
      selection: {isSelecting: false}
    };

    const topbar = new ChatTopbar(chat, sidebar, state.managers);
    topbar.constructUtils();
    topbar.construct();
    document.body.append(topbar.container);
    activeHosts.push(topbar.container);

    const toggleBtn = topbar.container.querySelector('[data-testid="chat-topbar-sidebar-toggle"]');
    expect(toggleBtn).toBeTruthy();
    expect(toggleBtn.getAttribute('aria-label')).toBe('Toggle info sidebar');
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');
    expect(toggleBtn.classList.contains('chat-topbar-right-sidebar-toggle')).toBe(true);
    expect(toggleBtn.classList.contains('is-active')).toBe(false);
    expect(toggleBtn.nextElementSibling).toBe(topbar.btnMore);

    // Default state: right sidebar is closed -> clicking chat title opens PeerProfileModal, NOT sidebar!
    topbar.chatInfo.click();
    await nextTick();
    expect(sidebar.toggleSidebar).not.toHaveBeenCalled();
    expect(state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]')).toBeTruthy();

    // Close modal before testing sidebar toggle
    state.overlayRoot.querySelector('[data-testid="peer-profile-modal-close"]').click();
    await nextTick();
    expect(state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]')).toBeNull();

    // Clicking topbar right-sidebar toggle opens #column-right and marks button active
    simulateClickEvent(toggleBtn);
    expect(sidebar.toggleSidebar).toHaveBeenCalledWith(true);
    expect(toggleBtn.classList.contains('is-active')).toBe(true);
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');

    // While right sidebar IS open, clicking chat title focuses sidebar profile tab instead of opening modal!
    topbar.chatInfo.click();
    await nextTick();
    expect(state.overlayRoot.querySelector('[data-testid="peer-profile-modal"]')).toBeNull();
    expect(sidebar.sharedMediaTab.scrollable.scrollIntoViewNew).toHaveBeenCalled();

    // Clicking topbar right-sidebar toggle again closes #column-right and clears .is-active
    simulateClickEvent(toggleBtn);
    expect(sidebar.toggleSidebar).toHaveBeenCalledWith(false);
    expect(toggleBtn.classList.contains('is-active')).toBe(false);
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');

    // External right_sidebar_toggle events keep button reactively synced
    state.eventSource.dispatchEventSingle('right_sidebar_toggle', true);
    expect(toggleBtn.classList.contains('is-active')).toBe(true);
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');

    state.eventSource.dispatchEventSingle('right_sidebar_toggle', false);
    expect(toggleBtn.classList.contains('is-active')).toBe(false);
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');

    topbar.destroy();
  });
});
