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
  default: {
    isCollapsed: () => false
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
    isBroadcast: () => false,
    updateTabState: () => {},
    getAppConfig: () => Promise.resolve({})
  }
}));

import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import {DIALOG_LIST_AVATAR_SIZE, DIALOG_LIST_ROW_HEIGHT} from '@components/autonomousDialogList/constants';
import {createDeferredSortedVirtualList} from '@components/deferredSortedVirtualList';
import {getIconContent} from '@components/icon';
import DialogsPlaceholder from '@helpers/dialogsPlaceholder';
import deferredPromise from '@helpers/cancellablePromise';
import {AppDialogsManager, DialogElement} from '@lib/appDialogsManager';
import rootScope from '@lib/rootScope';
import {UGRAM_UX_PRESETS} from '@/ugram/ux/presets';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function makePeerId(num, {isUser = true} = {}) {
  return Object.assign(Number(num), {
    isAnyChat: () => !isUser,
    isUser: () => isUser,
    toUserId: () => num
  });
}

function createDialogElementMock({isMainList = true, filterId} = {}) {
  const listEl = document.createElement('a');
  const statusSpan = document.createElement('span');
  const lastMessageSpan = document.createElement('span');
  const lastTimeSpan = document.createElement('span');
  const subtitleEl = document.createElement('div');
  const setBadgeState = vi.fn(function(state) {
    this.lastBadgeState = state;
  });
  return {
    isMainList,
    filterId,
    dom: {
      listEl,
      statusSpan,
      lastMessageSpan,
      lastTimeSpan,
      subtitleEl
    },
    setBadgeState
  };
}

function createManagerMock(overrides = {}) {
  const manager = Object.create(AppDialogsManager.prototype);
  manager.filterId = FOLDER_ID_ALL;
  manager.xds = {};
  manager.xd = {};
  manager.filtersRendered = {};
  manager.log = {error: vi.fn(), warn: vi.fn(), debug: vi.fn()};
  manager.getLastMessageForDialog = vi.fn(() => ({draftMessage: undefined, lastMessage: undefined}));
  manager.getRecentForumTopicsForDialog = vi.fn(() => undefined);
  manager.setRecentForumTopics = vi.fn(() => Promise.resolve());
  manager.getEmptySubtitle = vi.fn(() => undefined);
  manager.getTextColor = vi.fn(() => 'secondary-text-color');
  manager.managers = {
    appNotificationsManager: {
      isPeerLocalMuted: vi.fn(() => Promise.resolve(false))
    },
    dialogsStorage: {
      isDialogPinned: vi.fn(() => Promise.resolve(false)),
      getForumUnreadCount: vi.fn(() => Promise.resolve({count: 0, hasUnmuted: false}))
    }
  };
  return Object.assign(manager, overrides);
}

describe('AppDialogsManager setUnreadMessages & pinned badges', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('renders pinned badge when dialog.notify_settings has mute_until or silent (no TDZ error or hanging promise)', async() => {
    const manager = createManagerMock();
    const dialogElement = createDialogElementMock({isMainList: true, filterId: FOLDER_ID_ALL});
    const peerId = makePeerId(1001, {isUser: true});
    const dialog = {
      _: 'dialog',
      peerId,
      unread_count: 0,
      pFlags: {pinned: true},
      notify_settings: {_: 'peerNotifySettings', mute_until: 0, silent: false}
    };

    await manager.setUnreadMessages({dialog, dialogElement});
    await flush();

    expect(dialogElement.setBadgeState).toHaveBeenCalledTimes(1);
    expect(dialogElement.setBadgeState.mock.calls[0][0]).toMatchObject({
      pinned: true,
      muted: false,
      unread: false
    });
    expect(dialogElement.dom.setUnreadMessagePromise).toBeUndefined();
    expect(manager.managers.appNotificationsManager.isPeerLocalMuted).not.toHaveBeenCalled();
  });

  it('handles array-shaped notifyPeerTypeSettings and Saved Messages without hanging', async() => {
    const futureMute = Math.floor(Date.now() / 1000) + 3600;
    const manager = createManagerMock({
      notifyPeerTypeSettings: [
        {_: 'peerNotifySettings', mute_until: futureMute},
        {_: 'peerNotifySettings', mute_until: 0},
        {_: 'peerNotifySettings', silent: true}
      ]
    });

    const userDialogEl = createDialogElementMock({isMainList: true, filterId: FOLDER_ID_ALL});
    const userDialog = {
      _: 'dialog',
      peerId: makePeerId(2002, {isUser: true}),
      unread_count: 2,
      pFlags: {pinned: true},
      notify_settings: {_: 'peerNotifySettings'}
    };
    await manager.setUnreadMessages({dialog: userDialog, dialogElement: userDialogEl});
    await flush();

    expect(userDialogEl.setBadgeState).toHaveBeenCalledTimes(1);
    expect(userDialogEl.setBadgeState.mock.calls[0][0]).toMatchObject({
      pinned: true,
      muted: false,
      unread: true,
      unreadText: '2'
    });
    expect(userDialogEl.dom.setUnreadMessagePromise).toBeUndefined();

    const savedPeerId = makePeerId(rootScope.myId || 777, {isUser: true});
    const prevMyId = rootScope.myId;
    rootScope.myId = savedPeerId;
    try {
      const savedDialogEl = createDialogElementMock({isMainList: true, filterId: FOLDER_ID_ALL});
      const savedDialog = {
        _: 'dialog',
        peerId: savedPeerId,
        unread_count: 0,
        pFlags: {pinned: true},
        notify_settings: {_: 'peerNotifySettings', mute_until: futureMute}
      };
      await manager.setUnreadMessages({dialog: savedDialog, dialogElement: savedDialogEl});
      await flush();

      expect(savedDialogEl.setBadgeState).toHaveBeenCalledTimes(1);
      expect(savedDialogEl.setBadgeState.mock.calls[0][0]).toMatchObject({
        pinned: true,
        muted: false
      });
      expect(savedDialogEl.dom.setUnreadMessagePromise).toBeUndefined();
    } finally {
      rootScope.myId = prevMyId;
    }
  });

  it('uses dialogElement.filterId for custom folders (Pv) and Archive even when active tab differs', async() => {
    const PV_FILTER_ID = 12;
    const pinnedPeer = makePeerId(3001, {isUser: true});
    const unpinnedPeer = makePeerId(3002, {isUser: true});

    const manager = createManagerMock({
      filterId: FOLDER_ID_ALL,
      filtersRendered: {
        [PV_FILTER_ID]: {
          id: PV_FILTER_ID,
          filter: {id: PV_FILTER_ID, pinnedPeerIds: [pinnedPeer]}
        }
      }
    });

    const pvPinnedEl = createDialogElementMock({isMainList: false, filterId: PV_FILTER_ID});
    await manager.setUnreadMessages({
      dialog: {
        _: 'dialog',
        peerId: pinnedPeer,
        unread_count: 0,
        pFlags: {},
        notify_settings: {_: 'peerNotifySettings', mute_until: 0}
      },
      dialogElement: pvPinnedEl
    });
    expect(pvPinnedEl.setBadgeState).toHaveBeenCalledWith(expect.objectContaining({pinned: true}));

    const pvUnpinnedEl = createDialogElementMock({isMainList: false, filterId: PV_FILTER_ID});
    await manager.setUnreadMessages({
      dialog: {
        _: 'dialog',
        peerId: unpinnedPeer,
        unread_count: 0,
        pFlags: {pinned: true},
        notify_settings: {_: 'peerNotifySettings', mute_until: 0}
      },
      dialogElement: pvUnpinnedEl
    });
    expect(pvUnpinnedEl.setBadgeState).toHaveBeenCalledWith(expect.objectContaining({pinned: false}));

    // Archive row rendered while a custom folder is active still checks dialog.pFlags.pinned
    manager.filterId = PV_FILTER_ID;
    const archiveEl = createDialogElementMock({isMainList: false, filterId: FOLDER_ID_ARCHIVE});
    await manager.setUnreadMessages({
      dialog: {
        _: 'dialog',
        peerId: unpinnedPeer,
        unread_count: 0,
        pFlags: {pinned: true},
        notify_settings: {_: 'peerNotifySettings', mute_until: 0}
      },
      dialogElement: archiveEl
    });
    expect(archiveEl.setBadgeState).toHaveBeenCalledWith(expect.objectContaining({pinned: true}));
  });

  it('still renders pinned badges and settles promise when setLastMessagePromise rejects without superseding setUnreadMessages', async() => {
    const manager = createManagerMock();
    const dialogElement = createDialogElementMock({isMainList: true, filterId: FOLDER_ID_ALL});
    const peerId = makePeerId(4001, {isUser: true});
    const dialog = {
      _: 'dialog',
      peerId,
      unread_count: 1,
      pFlags: {pinned: true},
      notify_settings: {_: 'peerNotifySettings', mute_until: 0}
    };
    const failedLastMessage = deferredPromise();
    failedLastMessage.catch(() => {});
    failedLastMessage.reject(new Error('subtitle render error'));

    await manager.setUnreadMessages({
      dialog,
      dialogElement,
      setLastMessagePromise: failedLastMessage
    });
    await flush();

    expect(dialogElement.setBadgeState).toHaveBeenCalledTimes(1);
    expect(dialogElement.setBadgeState.mock.calls[0][0]).toMatchObject({
      pinned: true,
      unread: true,
      unreadText: '1'
    });
    expect(dialogElement.dom.setUnreadMessagePromise).toBeUndefined();
  });

  it('settles setLastMessagePromise when setLastMessage fails and handles concurrent calls cleanly', async() => {
    const manager = createManagerMock({
      getRecentForumTopicsForDialog: vi.fn()
        .mockImplementationOnce(() => Promise.reject(new Error('boom')))
        .mockImplementation(() => undefined)
    });
    const dialogElement = createDialogElementMock({isMainList: true, filterId: FOLDER_ID_ALL});
    const peerId = makePeerId(5001, {isUser: true});
    const dialog = {
      _: 'dialog',
      peerId,
      unread_count: 3,
      pFlags: {pinned: true},
      notify_settings: {_: 'peerNotifySettings', mute_until: 0}
    };

    await manager.setLastMessageN({dialog, dialogElement, setUnread: true});
    await flush();
    expect(dialogElement.dom.setLastMessagePromise).toBeUndefined();

    // Concurrent calls: second supersedes first, final badge state is applied cleanly
    const p1 = manager.setLastMessageN({
      dialog: {...dialog, unread_count: 1},
      dialogElement,
      setUnread: true
    });
    const p2 = manager.setLastMessageN({
      dialog: {...dialog, unread_count: 4},
      dialogElement,
      setUnread: true
    });
    await Promise.all([p1, p2]);
    await flush();

    expect(dialogElement.dom.setLastMessagePromise).toBeUndefined();
    expect(dialogElement.dom.setUnreadMessagePromise).toBeUndefined();
    expect(dialogElement.lastBadgeState).toMatchObject({
      pinned: true,
      unread: true,
      unreadText: '4'
    });
  });

  it('creates a discreet borderless pinned badge without identity-circle', () => {
    const subtitleEl = document.createElement('div');
    const instance = Object.create(DialogElement.prototype);
    instance.dom = {subtitleEl};

    instance.createPinnedBadge();

    const badge = instance.dom.pinnedBadge;
    expect(badge).toBeTruthy();
    expect(badge.classList.contains('dialog-subtitle-badge-pinned')).toBe(true);
    expect(badge.classList.contains('identity-circle')).toBe(false);
    expect(badge.textContent).toBe(getIconContent('pinnedchat_filled'));
  });
});

describe('chatlist row height & virtualizer sync (62px / 46px)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('uses 62px row height and 46px avatar across constants, virtualizer, placeholder, and default presets', () => {
    expect(DIALOG_LIST_ROW_HEIGHT).toBe(62);
    expect(DIALOG_LIST_AVATAR_SIZE).toBe(46);

    expect(UGRAM_UX_PRESETS.swift.policy.chatList.rowHeight).toBe(62);
    expect(UGRAM_UX_PRESETS.swift.policy.chatList.avatarSize).toBe(46);
    expect(UGRAM_UX_PRESETS.swift.css['--ugram-ux-chat-list-row-height']).toBe('62px');
    expect(UGRAM_UX_PRESETS.swift.css['--ugram-ux-chat-list-avatar-size']).toBe('46px');

    expect(UGRAM_UX_PRESETS.tdesktop.policy.chatList.rowHeight).toBe(62);
    expect(UGRAM_UX_PRESETS.tdesktop.policy.chatList.avatarSize).toBe(46);
    expect(UGRAM_UX_PRESETS.tdesktop.css['--ugram-ux-chat-list-row-height']).toBe('62px');
    expect(UGRAM_UX_PRESETS.tdesktop.css['--ugram-ux-chat-list-avatar-size']).toBe('46px');

    const placeholder = new DialogsPlaceholder();
    expect(placeholder.avatarSize).toBe(46);
    expect(placeholder.totalHeight).toBe(62);

    const host = document.createElement('div');
    Object.defineProperty(host, 'clientHeight', {configurable: true, value: 310});
    const rows = Array.from({length: 5}, (_, idx) => {
      const el = document.createElement('a');
      el.dataset.peerId = String(idx + 1);
      return {id: idx + 1, index: 100 - idx, value: el};
    });
    const list = createDeferredSortedVirtualList({
      scrollable: host,
      getItemElement: (value) => value,
      sortWith: (a, b) => b - a,
      itemSize: DIALOG_LIST_ROW_HEIGHT
    });
    host.append(list.list);
    document.body.append(host);
    list.addItems(rows);
    list.setWasAtLeastOnceFetched(true);
    list.setTotalCount(rows.length);

    expect(list.list.style.height).toBe(`${5 * 62 + 8}px`);
    expect(rows[0].value.style.top).toBe('0px');
    expect(rows[1].value.style.top).toBe('62px');
    expect(rows[2].value.style.top).toBe('124px');

    list.dispose();
  });
});
