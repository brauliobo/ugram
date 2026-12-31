import {beforeEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';

const mocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  flushHistory: vi.fn(),
  getPeer: vi.fn(),
  getPeerTitle: vi.fn(),
  toast: vi.fn(),
  wrapPeerTitle: vi.fn()
}));

vi.mock('@components/confirmationPopup', () => ({
  default: mocks.confirm
}));

vi.mock('@components/toast', () => ({
  toastNew: mocks.toast
}));

vi.mock('@components/wrappers/getPeerTitle', () => ({
  default: mocks.getPeerTitle
}));

vi.mock('@components/wrappers/peerTitle', () => ({
  default: mocks.wrapPeerTitle
}));

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getPeer: mocks.getPeer,
    getMessageByPeer: vi.fn()
  }
}));

vi.mock('@lib/rootScope', () => ({
  default: {
    myId: 777,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  }
}));

vi.mock('@lib/langPack', () => ({
  default: {
    getSnapshot: () => ({normalizedLanguageCode: 'en'}),
    subscribe: () => () => {}
  }
}));

vi.mock('@lib/appSettingsContract', () => ({
  createAppSettingsContract: () => ({
    getSnapshot: () => ({translations: {doNotTranslate: []}})
  })
}));

import parseChatSpecificTag from '@lib/richTextProcessor/parseChatSpecificTag';
import searchByTag from '@lib/richTextProcessor/searchByTag';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import canClearHistory from '@appManagers/utils/chats/canClearHistory';
import clearHistoryWithConfirmation from '@components/clearHistory';
import isOwnMessage from '@appManagers/utils/messages/isOwnMessage';
import isLocalMessage from '@appManagers/utils/messages/isLocalMessage';
import {ChatType, translatesMessage, translatesOwnMessage} from '@components/chat/chatType';
import {createPeerLanguageController} from '@stores/peerLanguage';
import useChatListUnreadOnly from '@stores/chatListUnreadOnly';
import DialogsStorage from '@lib/storages/dialogs';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('Wave A Feature 1: chat-specific #tag@chat and $tag@chat search', () => {
  it('parses hashtags and cashtags with optional valid chat usernames', () => {
    expect(parseChatSpecificTag('news')).toEqual({query: '#news'});
    expect(parseChatSpecificTag('news@telegram')).toEqual({query: '#news', username: 'telegram'});
    expect(parseChatSpecificTag('$TON')).toEqual({query: '$TON'});
    expect(parseChatSpecificTag('$TON@toncoin')).toEqual({query: '$TON', username: 'toncoin'});
    expect(parseChatSpecificTag('news@ab')).toEqual({query: '#news@ab'});
    expect(parseChatSpecificTag('@telegram')).toEqual({query: '#@telegram'});
  });

  it('parses hashtag and cashtag entities including @username suffixes', () => {
    const text = 'Check #updates@telegram and $TON@toncoin but not $ton or $TOOLONGTAG';
    const entities = parseEntities(text);
    const extracted = entities
      .filter((e) => e._ === 'messageEntityHashtag' || e._ === 'messageEntityCashtag')
      .map((e) => ({type: e._, text: text.slice(e.offset, e.offset + e.length)}));

    expect(extracted).toEqual([
      {type: 'messageEntityHashtag', text: '#updates@telegram'},
      {type: 'messageEntityCashtag', text: '$TON@toncoin'}
    ]);
  });

  it('searches locally first, then resolves chat username and re-activates search when current', async() => {
    const activateSearch = vi.fn();
    const resolveUsername = vi.fn(async() => ({_: 'channel', id: 42}));
    const openPeer = vi.fn(async() => {});
    const onResolveError = vi.fn();

    await searchByTag({
      query: '#updates ',
      username: 'telegram',
      activateSearch,
      resolveUsername,
      openPeer,
      isCurrent: () => true,
      onResolveError
    });

    expect(activateSearch).toHaveBeenCalledTimes(2);
    expect(activateSearch).toHaveBeenNthCalledWith(1, '#updates ');
    expect(resolveUsername).toHaveBeenCalledWith('telegram');
    expect(openPeer).toHaveBeenCalledWith({_: 'channel', id: 42});
    expect(onResolveError).not.toHaveBeenCalled();
  });

  it('ignores stale resolves and reports errors when still current', async() => {
    const activateSearch = vi.fn();
    const openPeer = vi.fn();
    const onResolveError = vi.fn();
    let current = true;

    await searchByTag({
      query: '$TON ',
      username: 'missingchat',
      activateSearch,
      resolveUsername: async() => {
        throw {type: 'USERNAME_NOT_OCCUPIED'};
      },
      openPeer,
      isCurrent: () => current,
      onResolveError
    });
    expect(onResolveError).toHaveBeenCalledWith({type: 'USERNAME_NOT_OCCUPIED'});
    expect(openPeer).not.toHaveBeenCalled();

    onResolveError.mockClear();
    current = false;
    await searchByTag({
      query: '$TON ',
      username: 'missingchat',
      activateSearch,
      resolveUsername: async() => {
        throw {type: 'USERNAME_NOT_OCCUPIED'};
      },
      openPeer,
      isCurrent: () => current,
      onResolveError
    });
    expect(onResolveError).not.toHaveBeenCalled();
  });
});

describe('Wave A Feature 2: Archive folder search (DialogsStorage.searchFolderDialogs)', () => {
  it('merges local archived dialogs with server matches belonging to the archive folder', async() => {
    const storage = Object.create(DialogsStorage.prototype);
    storage.isDialogsLoaded = vi.fn(() => false);
    storage.getDialogs = vi.fn(async() => ({
      dialogs: [{peerId: 101}]
    }));
    storage.appUsersManager = {
      searchContacts: vi.fn(async() => ({my_results: [101, 202, 303]}))
    };
    storage.getDialogOnly = vi.fn((peerId) => {
      if(peerId === 101) return {peerId: 101, folder_id: FOLDER_ID_ARCHIVE};
      if(peerId === 202) return {peerId: 202, folder_id: FOLDER_ID_ALL};
      return undefined;
    });
    storage.appMessagesManager = {
      reloadConversation: vi.fn(async(peerId) => ({peerId, folder_id: FOLDER_ID_ARCHIVE}))
    };

    const peerIds = await storage.searchFolderDialogs('test', FOLDER_ID_ARCHIVE, 20);
    expect(peerIds).toEqual([101, 303]);
    expect(storage.appMessagesManager.reloadConversation).toHaveBeenCalledWith(303);
  });

  it('skips server searchContacts when the archive folder is already fully loaded', async() => {
    const storage = Object.create(DialogsStorage.prototype);
    storage.isDialogsLoaded = vi.fn(() => true);
    storage.getDialogs = vi.fn(async() => ({
      dialogs: [{peerId: 101}, {peerId: 404}]
    }));
    storage.appUsersManager = {
      searchContacts: vi.fn()
    };

    const peerIds = await storage.searchFolderDialogs('test', FOLDER_ID_ARCHIVE, 20);
    expect(peerIds).toEqual([101, 404]);
    expect(storage.appUsersManager.searchContacts).not.toHaveBeenCalled();
  });
});

describe('Wave A Feature 3: Clear History', () => {
  const CHANNEL = {
    _: 'channel',
    id: 1,
    access_hash: '1',
    title: 'Chat',
    date: 1,
    photo: {_: 'chatPhotoEmpty'},
    pFlags: {}
  };
  const channel = (pFlags, rest) => ({...CHANNEL, ...rest, pFlags});

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.wrapPeerTitle.mockResolvedValue('PeerTitle');
    mocks.getPeerTitle.mockResolvedValue('Alice');
    mocks.flushHistory.mockResolvedValue(true);
  });

  it('evaluates canClearHistory rules accurately across peer types', () => {
    expect(canClearHistory({_: 'user', id: 1, pFlags: {}})).toBe(true);
    expect(canClearHistory({_: 'user', id: 2, pFlags: {bot: true}})).toBe(true);
    expect(canClearHistory({_: 'chat', id: 3, pFlags: {}})).toBe(true);
    expect(canClearHistory({_: 'chat', id: 4, pFlags: {deactivated: true}})).toBe(false);

    expect(canClearHistory(channel({megagroup: true}))).toBe(true);
    expect(canClearHistory(channel({megagroup: true}, {username: 'pub'}))).toBe(false);
    expect(canClearHistory(channel({megagroup: true, forum: true}))).toBe(false);
    expect(canClearHistory(channel({megagroup: true, left: true}))).toBe(false);
    expect(canClearHistory(channel({megagroup: true, monoforum: true}))).toBe(false);

    expect(canClearHistory(channel({}))).toBe(false);
    expect(canClearHistory(channel({creator: true}))).toBe(true);
    expect(canClearHistory(channel({}, {
      admin_rights: {_: 'chatAdminRights', pFlags: {delete_messages: true}}
    }))).toBe(true);
    expect(canClearHistory(channel({megagroup: true}, {
      username: 'pub',
      admin_rights: {_: 'chatAdminRights', pFlags: {delete_messages: true}}
    }))).toBe(true);
  });

  it('prompts with appropriate checkbox and invokes flushHistory with revoke flag', async() => {
    const managers = ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({appMessagesManager: {flushHistory: mocks.flushHistory}});

    // Private chat with another user -> checkbox shown, passes chosen revoke
    mocks.getPeer.mockReturnValue({_: 'user', id: 5, pFlags: {}});
    mocks.confirm.mockResolvedValueOnce(true);
    expect(await clearHistoryWithConfirmation({peerId: 5, managers})).toBe(true);
    expect(mocks.confirm).toHaveBeenCalledWith(expect.objectContaining({
      descriptionLangKey: 'AreYouSureClearHistoryWithUser',
      checkbox: {text: 'ClearHistoryOptionAlso', textArgs: ['Alice']}
    }));
    expect(mocks.flushHistory).toHaveBeenCalledWith({peerId: 5, justClear: true, revoke: true});

    // Broadcast channel creator -> no checkbox, always revokes for everyone
    mocks.confirm.mockClear();
    mocks.flushHistory.mockClear();
    mocks.getPeer.mockReturnValue(channel({creator: true}));
    mocks.confirm.mockResolvedValueOnce(false);
    expect(await clearHistoryWithConfirmation({peerId: -1, managers})).toBe(true);
    expect(mocks.confirm).toHaveBeenCalledWith(expect.objectContaining({
      descriptionLangKey: 'AreYouSureClearHistoryWithChannel',
      checkbox: undefined
    }));
    expect(mocks.flushHistory).toHaveBeenCalledWith({peerId: -1, justClear: true, revoke: true});

    // Cancelled popup -> does not call flushHistory
    mocks.flushHistory.mockClear();
    mocks.confirm.mockRejectedValueOnce(new Error('cancelled'));
    expect(await clearHistoryWithConfirmation({peerId: -1, managers})).toBe(false);
    expect(mocks.flushHistory).not.toHaveBeenCalled();
  });
});

describe('Wave A Feature 4: Translate own sent messages', () => {
  it('identifies own and local messages accurately', () => {
    expect(isOwnMessage({pFlags: {out: true}}, 777)).toBe(true);
    expect(isOwnMessage({pFlags: {}, fromId: 777}, 777)).toBe(true);
    expect(isOwnMessage({pFlags: {}, fromId: 123}, 777)).toBe(false);
    expect(isOwnMessage({message: 'plain'}, undefined)).toBe(false);

    expect(isLocalMessage({pFlags: {is_outgoing: true}})).toBe(true);
    expect(isLocalMessage({pFlags: {currentlyTyping: true}})).toBe(true);
    expect(isLocalMessage({pFlags: {out: true}})).toBe(false);
  });

  it('determines own-message translation eligibility across chat types and checklists', () => {
    const regularOwn = {_: 'message', pFlags: {out: true}};
    const scheduledOwn = {_: 'message', pFlags: {out: true, is_scheduled: true}};
    const checklistOwn = {
      _: 'message',
      pFlags: {out: true},
      rich_message: {
        _: 'richMessage',
        blocks: [{
          _: 'pageBlockList',
          items: [{_: 'pageListItemText', pFlags: {checkbox: true}}]
        }]
      }
    };

    expect(translatesOwnMessage(ChatType.Chat, regularOwn)).toBe(true);
    expect(translatesMessage(ChatType.Chat, regularOwn)).toBe(true);
    expect(translatesOwnMessage(ChatType.Search, regularOwn)).toBe(false);
    expect(translatesOwnMessage(ChatType.Scheduled, regularOwn)).toBe(false);
    expect(translatesOwnMessage(ChatType.Logs, regularOwn)).toBe(false);
    expect(translatesOwnMessage(ChatType.Chat, scheduledOwn)).toBe(false);
    expect(translatesOwnMessage(ChatType.Chat, checklistOwn)).toBe(false);
    expect(translatesMessage(ChatType.Search, {_: 'message', pFlags: {}})).toBe(true);
  });

  it('excludes own messages (except channel posts) from peer language detection', async() => {
    const messages = new Map();
    const controller = createPeerLanguageController({
      detectLanguage: vi.fn(async(text) => text.startsWith('fr') ? 'fr' : 'en'),
      getBrowserLanguage: () => 'en',
      getLanguageSnapshot: () => ({normalizedLanguageCode: 'en'}),
      getMessage: (_peerId, mid) => messages.get(mid),
      getMyId: () => 700,
      getSettings: () => ({translations: {doNotTranslate: []}}),
      subscribeLanguage: () => () => {},
      subscribeSettings: () => () => {}
    });

    // Private chat: 4 French incoming + 8 English outgoing => still detected as French
    const peerId = 711;
    controller.setLoaded(peerId);
    for(let i = 0; i < 4; ++i) {
      const msg = {_: 'message', pFlags: {}, message: `fr ${i}`};
      messages.set(100 + i, msg);
      await controller.processMessage(peerId, 100 + i, msg);
    }
    for(let i = 0; i < 8; ++i) {
      const msg = {_: 'message', pFlags: {out: true}, message: `en ${i}`};
      messages.set(200 + i, msg);
      await controller.processMessage(peerId, 200 + i, msg);
    }
    expect(controller.getPeerLanguage(peerId, true)).toBe('fr');

    // Channel posts: out + post DO count
    const channelId = -712;
    controller.setLoaded(channelId);
    for(let i = 0; i < 8; ++i) {
      const post = {_: 'message', pFlags: {out: true, post: true}, message: `fr post ${i}`};
      messages.set(300 + i, post);
      await controller.processMessage(channelId, 300 + i, post);
    }
    expect(controller.getPeerLanguage(channelId, true)).toBe('fr');
  });
});

describe('Wave A Feature 6: Show Unread Only per folder', () => {
  it('toggles chatListUnreadOnly store reactively', () => {
    const [unreadOnly, setUnreadOnly] = useChatListUnreadOnly();
    expect(unreadOnly()).toBe(false);
    setUnreadOnly(true);
    expect(unreadOnly()).toBe(true);
    setUnreadOnly(false);
    expect(unreadOnly()).toBe(false);
  });

  it('filters getNextDialog to shownPeerIds while keeping currentPeerId in sequence', () => {
    const storage = Object.create(DialogsStorage.prototype);
    storage.getFolderDialogs = vi.fn(() => [
      {peerId: 1},
      {peerId: 2},
      {peerId: 3},
      {peerId: 4}
    ]);

    // When only peers 1 and 4 are shown, stepping down from 1 jumps directly to 4
    expect(storage.getNextDialog(1, true, FOLDER_ID_ALL, [1, 4])).toEqual({peerId: 4});
    // Stepping down from current peer 2 (even if not in shownPeerIds) still moves to 4
    expect(storage.getNextDialog(2, true, FOLDER_ID_ALL, [1, 4])).toEqual({peerId: 4});
    expect(storage.getNextDialog(4, false, FOLDER_ID_ALL, [1, 4])).toEqual({peerId: 1});
  });

  it('pages unread and kept dialogs in getUnreadDialogs', async() => {
    const storage = Object.create(DialogsStorage.prototype);
    storage.prepareFolderForFilter = vi.fn();
    storage.appMessagesManager = {fillConversations: vi.fn(async() => {})};
    storage.getFolder = vi.fn(() => ({unreadPeerIds: new Set([1, 3])}));
    storage.getFolderDialogs = vi.fn(() => [
      {_: 'dialog', peerId: 1, index_0: 400},
      {_: 'dialog', peerId: 2, index_0: 300},
      {_: 'dialog', peerId: 3, index_0: 200},
      {_: 'dialog', peerId: 4, index_0: 100}
    ]);
    storage.getDialogIndexKeyByFilterId = vi.fn(() => 'index_0');
    storage.getDialogIndex = vi.fn((dialog, key) => dialog[key]);

    // Peer 2 was read while list stayed open (kept via keepPeerIds)
    const page1 = await storage.getUnreadDialogs({
      filterId: FOLDER_ID_ALL,
      limit: 2,
      keepPeerIds: [2]
    });
    expect(page1.dialogs.map((d) => d.peerId)).toEqual([1, 2]);
    expect(page1.count).toBe(3);
    expect(page1.isEnd).toBe(false);
    expect(page1.unreadPeerIds).toEqual([1, 3]);

    const page2 = await storage.getUnreadDialogs({
      filterId: FOLDER_ID_ALL,
      offsetIndex: 300,
      limit: 2,
      keepPeerIds: [2]
    });
    expect(page2.dialogs.map((d) => d.peerId)).toEqual([3]);
    expect(page2.isEnd).toBe(true);
  });
});
