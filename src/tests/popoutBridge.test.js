import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';

import {
  applyPopoutLayoutClass,
  canOpenPopout,
  getPopoutParams,
  isPopoutWindow,
  openChatInNewWindow,
  openMediaInNewWindow,
  POPOUT_CHAT_CLASS,
  POPOUT_CHAT_FEATURES,
  POPOUT_MEDIA_CLASS,
  POPOUT_MEDIA_FEATURES,
  POPOUT_STYLE_ID
} from '@lib/popoutBridge';

const menuMocks = vi.hoisted(() => ({
  contextMenuOptions: undefined,
  peers:              new Map(),
  dialogs:            new Map()
}));

vi.mock('@helpers/dom/createContextMenu', () => ({
  default: (options) => {
    menuMocks.contextMenuOptions = options;
    return options;
  }
}));
vi.mock('@environment/sharedWorkerSupport', () => ({default: true}));
vi.mock('@lib/appDialogsManager', () => ({
  default: {
    filterId:                0,
    openDialogInNewTab:      vi.fn(),
    toggleForumTabByPeerId:  vi.fn()
  },
  findDialogListElement: (target) => target
}));
vi.mock('@lib/appImManager', () => ({
  default: {toggleViewAsMessages: vi.fn()}
}));
vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getChat:            () => undefined,
    getPeer:            (peerId) => menuMocks.peers.get(+peerId),
    getCommunityDialog: () => undefined,
    isForum:            () => false,
    isBotforum:         () => false
  }
}));
vi.mock('@lib/rootScope', () => ({
  default: {myId: 1..toPeerId(false)}
}));
vi.mock('@stores/appSettings', () => ({
  useAppSettings: () => [{savedAsForum: false}]
}));
vi.mock('@lib/langPack', () => ({
  i18n:  (key) => document.createTextNode(key),
  _i18n: vi.fn()
}));
vi.mock('@components/createSubmenuTrigger', () => ({
  default: ({options}) => ({...options, onClick: vi.fn()})
}));
vi.mock('@components/popups', () => ({default: {createPopup: vi.fn()}}));
vi.mock('@components/popups/deleteDialog', () => ({default: vi.fn()}));
vi.mock('@components/popups/mute', () => ({default: vi.fn()}));
vi.mock('@components/popups/limit', () => ({default: vi.fn()}));
vi.mock('@components/popups/chatPreview', () => ({
  default:                        vi.fn(),
  chatPreviewAnchorFromDialogRow: vi.fn()
}));
vi.mock('@components/toast', () => ({toastNew: vi.fn()}));
vi.mock('@components/confirmationPopup', () => ({default: vi.fn()}));
vi.mock('@components/wrappers/getPeerTitle', () => ({default: vi.fn()}));
vi.mock('@components/chat/removeFee', () => ({openRemoveFeePopup: vi.fn()}));
vi.mock('@components/communities/leaveCommunity', () => ({
  default:           vi.fn(),
  canLeaveCommunity: () => true
}));
vi.mock('@components/clearHistory', () => ({default: vi.fn()}));

import DialogsContextMenu from '@components/dialogsContextMenu';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('popoutBridge', () => {
  let prevElectronHelpers;

  beforeEach(() => {
    prevElectronHelpers = window.electronHelpers;
    delete window.electronHelpers;
    document.documentElement.classList.remove(POPOUT_CHAT_CLASS, POPOUT_MEDIA_CLASS);
    document.getElementById(POPOUT_STYLE_ID)?.remove();
    menuMocks.contextMenuOptions = undefined;
    menuMocks.peers.clear();
    menuMocks.dialogs.clear();
  });

  afterEach(() => {
    if(prevElectronHelpers === undefined) {
      delete window.electronHelpers;
    } else {
      window.electronHelpers = prevElectronHelpers;
    }
    vi.restoreAllMocks();
  });

  it('parses popout URL query parameters for chat, media, and regular windows', () => {
    expect(isPopoutWindow('')).toBe(false);
    expect(getPopoutParams('')).toBeNull();
    expect(getPopoutParams('?ugramPopout=unknown&peerId=1')).toBeNull();

    expect(isPopoutWindow('?ugramPopout=chat&peerId=-10012345&threadId=19')).toBe(true);
    expect(getPopoutParams('?ugramPopout=chat&peerId=-10012345&threadId=19')).toEqual({
      mode:     'chat',
      kind:     'chat',
      peerId:   '-10012345',
      threadId: 19,
      mid:      undefined
    });

    expect(getPopoutParams('?ugramPopout=chat&peerId=42')).toEqual({
      mode:     'chat',
      kind:     'chat',
      peerId:   '42',
      threadId: undefined,
      mid:      undefined
    });

    expect(isPopoutWindow('?ugramPopout=media&peerId=-100555&mid=700')).toBe(true);
    expect(getPopoutParams('?ugramPopout=media&peerId=-100555&mid=700')).toEqual({
      mode:     'media',
      kind:     'media',
      peerId:   '-100555',
      threadId: undefined,
      mid:      700
    });
  });

  it('detects popout capability safely and ignores DOM clobbering', () => {
    expect(canOpenPopout()).toBe(false);
    expect(canOpenPopout({allowWebFallback: true})).toBe(true);

    // Simulate DOM clobbering where electronHelpers is a DOM element
    window.electronHelpers = document.createElement('div');
    expect(canOpenPopout()).toBe(false);

    window.electronHelpers = {
      popout: {
        openChat:  vi.fn(),
        openMedia: vi.fn()
      }
    };
    expect(canOpenPopout()).toBe(true);
  });

  it('opens chat and media popouts via Electron IPC when available', async() => {
    const openChat = vi.fn(async(payload) => ({
      ok:     true,
      key:    `chat:${payload.peerId}:${payload.threadId || 0}`,
      reused: false
    }));
    const openMedia = vi.fn(async(payload) => ({
      ok:     true,
      key:    `media:${payload.peerId}:${payload.mid}`,
      reused: false
    }));
    window.electronHelpers = {popout: {openChat, openMedia}};

    const chatRes = await openChatInNewWindow({peerId: -10077, threadId: 5, title: 'Engineering'});
    expect(openChat).toHaveBeenCalledWith({
      peerId:   '-10077',
      threadId: 5,
      title:    'Engineering'
    });
    expect(chatRes).toMatchObject({
      ok:     true,
      via:    'electron',
      key:    'chat:-10077:5',
      reused: false
    });

    const mediaRes = await openMediaInNewWindow({peerId: -10077, mid: 321, title: 'photo.jpg'});
    expect(openMedia).toHaveBeenCalledWith({
      peerId: '-10077',
      mid:    321,
      title:  'photo.jpg'
    });
    expect(mediaRes).toMatchObject({
      ok:     true,
      via:    'electron',
      key:    'media:-10077:321',
      reused: false
    });

    expect(await openChatInNewWindow({peerId: 0})).toEqual({ok: false, error: 'INVALID_PEER_ID'});
    expect(await openMediaInNewWindow({peerId: -10077})).toEqual({ok: false, error: 'INVALID_PARAMS'});
  });

  it('falls back to window.open in web mode when Electron IPC is absent', async() => {
    const fakePopup = {focus: vi.fn()};
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(fakePopup);

    const chatRes = await openChatInNewWindow({peerId: -10088, threadId: 12});
    expect(openSpy).toHaveBeenCalledWith(
      expect.stringContaining('ugramPopout=chat&peerId=-10088&threadId=12#-10088'),
      'ugram-popout-chat--10088-12',
      POPOUT_CHAT_FEATURES
    );
    expect(fakePopup.focus).toHaveBeenCalledOnce();
    expect(chatRes).toMatchObject({
      ok:  true,
      via: 'window.open',
      key: 'chat:-10088:12'
    });

    const mediaRes = await openMediaInNewWindow({peerId: 42, mid: 900});
    expect(openSpy).toHaveBeenLastCalledWith(
      expect.stringContaining('ugramPopout=media&peerId=42&mid=900#42'),
      'ugram-popout-media-42-900',
      POPOUT_MEDIA_FEATURES
    );
    expect(mediaRes).toMatchObject({
      ok:  true,
      via: 'window.open',
      key: 'media:42:900'
    });

    openSpy.mockReturnValueOnce(null);
    const blockedRes = await openChatInNewWindow({peerId: 42});
    expect(blockedRes).toMatchObject({
      ok:    false,
      via:   'window.open',
      error: 'POPUP_BLOCKED'
    });
  });

  it('applies and cleans up popout layout classes and sidebar-hiding style on documentElement', () => {
    expect(applyPopoutLayoutClass(document, '?ugramPopout=chat&peerId=-1001')).toBe(true);
    expect(document.documentElement.classList.contains(POPOUT_CHAT_CLASS)).toBe(true);
    expect(document.documentElement.classList.contains(POPOUT_MEDIA_CLASS)).toBe(false);
    const styleEl = document.getElementById(POPOUT_STYLE_ID);
    expect(styleEl).not.toBeNull();
    expect(styleEl.textContent).toContain('#column-left');

    // Idempotent second call does not duplicate style element
    applyPopoutLayoutClass(document, '?ugramPopout=chat&peerId=-1001');
    expect(document.querySelectorAll(`#${POPOUT_STYLE_ID}`)).toHaveLength(1);

    // Switching to media popout swaps classes and removes chat sidebar-hide style
    expect(applyPopoutLayoutClass(document, '?ugramPopout=media&peerId=-1001&mid=5')).toBe(true);
    expect(document.documentElement.classList.contains(POPOUT_CHAT_CLASS)).toBe(false);
    expect(document.documentElement.classList.contains(POPOUT_MEDIA_CLASS)).toBe(true);
    expect(document.getElementById(POPOUT_STYLE_ID)).toBeNull();

    // Normal window removes both classes
    expect(applyPopoutLayoutClass(document, '')).toBe(false);
    expect(document.documentElement.classList.contains(POPOUT_CHAT_CLASS)).toBe(false);
    expect(document.documentElement.classList.contains(POPOUT_MEDIA_CLASS)).toBe(false);
  });

  it('wires Open in New Window in DialogsContextMenu when Electron popout is available', async() => {
    const openChat = vi.fn(async() => ({ok: true, key: 'chat:-20:0', reused: false}));
    window.electronHelpers = {popout: {openChat}};

    const peerId = (20).toPeerId(true);
    menuMocks.peers.set(+peerId, {_: 'channel', id: 20, title: 'Release Channel', pFlags: {}});
    menuMocks.dialogs.set(+peerId, {_: 'dialog', peerId, folder_id: 0, unread_count: 0, pFlags: {}});

    const managers = ((__m) => { mockBackend({chats: {...__m.appChatsManager}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, account: {...__m.appNotificationsManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, dialogs: {...__m.dialogsStorage, ...__m.filtersStorage}}); return __m; })({
      appChatsManager:         {getChat: async() => undefined},
      appMessagesManager:      {isDialogUnread: vi.fn().mockResolvedValue(false)},
      appNotificationsManager: {isPeerLocalMuted: vi.fn().mockResolvedValue(false)},
      appPeersManager:         {getDeleteButtonText: vi.fn().mockResolvedValue('DeleteChat')},
      dialogsStorage:          {
        getAnyDialog:   async(id) => menuMocks.dialogs.get(+id),
        canManageTopic: async() => false
      },
      filtersStorage: {getDialogFilters: vi.fn().mockResolvedValue([])}
    });

    const li = document.createElement('li');
    li.classList.add('chatlist-chat');
    li.dataset.peerId = '' + peerId;
    const titleSpan = document.createElement('span');
    titleSpan.className = 'peer-title';
    titleSpan.textContent = 'Release Channel';
    li.append(titleSpan);

    const menu = new DialogsContextMenu(managers);
    menu.attach(document.createElement('ul'));
    await menuMocks.contextMenuOptions.onOpen(undefined, li);

    const visibleButtons = [];
    for(const button of menuMocks.contextMenuOptions.buttons) {
      if(!button.verify || (await button.verify())) {
        visibleButtons.push(button);
      }
    }

    const popoutButton = visibleButtons.find((btn) => btn.regularText === 'Open in New Window');
    expect(popoutButton).toBeDefined();

    const clickEvent = {preventDefault: vi.fn(), stopPropagation: vi.fn()};
    popoutButton.onClick(clickEvent);
    expect(openChat).toHaveBeenCalledWith({
      peerId: '' + peerId,
      title:  'Release Channel'
    });
  });
});
