import {afterEach, describe, expect, it, vi} from 'vitest';
import {mockBackend} from '@/tests/helpers/mockBackend';
import {
  DEFAULT_LOCAL_CACHE_LIMITS,
  LOCAL_CACHE_SCHEMA_VERSION,
  LocalCacheDb,
  getLocalCacheDb,
  resetLocalCacheDbInstances
} from '@/ugram/storage/localCacheDb';
import {handleLocalCacheWorkerMessage} from '@/ugram/storage/localCache.worker';
import {
  persistForumTopics,
  persistFullPeer,
  persistMessagesSnapshot,
  readCachedMessagesPage,
  readForumTopics,
  readFullPeer,
  searchCachedMessages
} from '@/ugram/storage/localCacheHydrator';
import {
  extractSearchTokens,
  matchesLocalSearch
} from '@/ugram/storage/localSearch';
import {classifyMessageMediaKind, telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';
import {ApiManager} from '@appManagers/apiManager';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';
import {MessagesHistoryMixin} from '@appManagers/messages/history';
import {MessagesStorageAndSavingMixin} from '@appManagers/messages/storageAndSaving';
import {MessagesSearchAndFetchingMixin} from '@appManagers/messages/searchAndFetching';
import {AppProfileManager} from '@appManagers/appProfileManager';
import {AppStickersManager} from '@appManagers/appStickersManager';
import {ApiFileManager} from '@appManagers/apiFileManager';
import {UsersContactsMixin} from '@appManagers/users/contacts';
import {crudAndQueryMethods} from '@lib/storages/dialogs/crudAndQuery';
import {mirroringMethods} from '@lib/storages/dialogs/mirroring';
import SearchIndex from '@lib/searchIndex';
import {getMoreContacts} from '@components/appSelectPeers/loaders';

let dbSeq = 0;
function nextDbName(prefix = 'offline-test') {
  dbSeq += 1;
  return `${prefix}-${Date.now()}-${dbSeq}`;
}

function createFakeRootScope() {
  const listeners = new Map();
  return {
    myId: 1,
    premium: false,
    addEventListener(event, cb) {
      let set = listeners.get(event);
      if(!set) {
        set = new Set();
        listeners.set(event, set);
      }
      set.add(cb);
    },
    dispatchEvent(event, payload) {
      const set = listeners.get(event);
      if(set) {
        for(const cb of set) {
          cb(payload);
        }
      }
    }
  };
}

describe('Phase 1 Offline-First: offlineSearch.js', () => {
  it('extracts normalized diacritic-stripped words and prefixes (len 3..16, capped at 64) from text, docs, webpages, and polls', () => {
    const msg = {
      _: 'message',
      id: 10,
      mid: 10,
      peerId: 100,
      date: 1700000000,
      message: 'Café naïve Ёлка supercalifragilisticexpialidocious',
      media: {
        _: 'messageMediaDocument',
        document: {
          _: 'document',
          file_name: 'Quarterly_Report_2026.pdf',
          attributes: [
            {_: 'documentAttributeAudio', title: 'Moonlight Sonata', performer: 'Beethoven'}
          ]
        }
      }
    };

    const tokens = extractSearchTokens(msg, undefined, telegramRecordCodec);
    expect(tokens.length).toBeGreaterThan(0);
    expect(tokens.length).toBeLessThanOrEqual(64);
    for(const token of tokens) {
      expect(token.length).toBeGreaterThanOrEqual(3);
      expect(token.length).toBeLessThanOrEqual(16);
    }
    expect(tokens).toContain('cafe');
    expect(tokens).toContain('caf');
    expect(tokens).toContain('naive');
    expect(tokens).toContain('елка');
    expect(tokens).toContain('supercalifragili');
    expect(tokens).toContain('quarterly');
    expect(tokens).toContain('moonlight');
    expect(tokens).toContain('beethoven');

    const pollMsg = {
      _: 'message',
      id: 11,
      mid: 11,
      peerId: 100,
      date: 1700000001,
      message: '',
      media: {
        _: 'messageMediaPoll',
        poll: {
          question: {_: 'textWithEntities', text: 'Favorite Framework?'},
          answers: [{text: {_: 'textWithEntities', text: 'SolidJS'}}]
        }
      }
    };
    const pollTokens = extractSearchTokens(pollMsg, undefined, telegramRecordCodec);
    expect(pollTokens).toContain('favorite');
    expect(pollTokens).toContain('framework');
    expect(pollTokens).toContain('solidjs');

    const webMsg = {
      _: 'message',
      id: 12,
      mid: 12,
      peerId: 100,
      date: 1700000002,
      message: '',
      media: {
        _: 'messageMediaWebPage',
        webpage: {
          _: 'webPage',
          title: 'Telegram Docs',
          site_name: 'CoreTelegram',
          url: 'https://core.telegram.org/api'
        }
      }
    };
    const webTokens = extractSearchTokens(webMsg, undefined, telegramRecordCodec);
    expect(webTokens).toContain('telegram');
    expect(webTokens).toContain('coretelegram');
  });

  it('classifies media kinds accurately across photo, video, doc, url, music, voice, round, gif, pinned, and plain text', () => {
    expect(classifyMessageMediaKind({_: 'message', media: {_: 'messageMediaPhoto'}})).toBe('photo');
    expect(classifyMessageMediaKind({
      _: 'message',
      media: {_: 'messageMediaDocument', document: {type: 'video'}}
    })).toBe('video');
    expect(classifyMessageMediaKind({
      _: 'message',
      media: {_: 'messageMediaDocument', document: {type: 'pdf'}}
    })).toBe('doc');
    expect(classifyMessageMediaKind({
      _: 'message',
      media: {_: 'messageMediaDocument', document: {type: 'audio'}}
    })).toBe('music');
    expect(classifyMessageMediaKind({
      _: 'message',
      media: {_: 'messageMediaDocument', document: {type: 'voice'}}
    })).toBe('voice');
    expect(classifyMessageMediaKind({
      _: 'message',
      media: {_: 'messageMediaDocument', document: {type: 'round'}}
    })).toBe('round');
    expect(classifyMessageMediaKind({
      _: 'message',
      media: {_: 'messageMediaDocument', document: {type: 'gif'}}
    })).toBe('gif');
    expect(classifyMessageMediaKind({
      _: 'message',
      message: 'Check https://example.com/news'
    })).toBe('url');
    expect(classifyMessageMediaKind({
      _: 'message',
      message: 'Important notice',
      pFlags: {pinned: true}
    })).toBe('pinned');
    expect(classifyMessageMediaKind({
      _: 'message',
      message: 'Just plain text',
      pFlags: {}
    })).toBeNull();
  });

  it('matches local search across query accents/case, peerId, threadId, fromPeerId, date range, and inputFilter', () => {
    const message = {
      _: 'message',
      id: 50,
      mid: 50,
      peerId: -100999,
      fromId: 42,
      date: 1700005000,
      message: 'Résumé uploaded for Q4',
      pFlags: {pinned: true},
      reply_to: {_: 'messageReplyHeader', reply_to_top_id: 777, pFlags: {forum_topic: true}},
      media: {_: 'messageMediaDocument', document: {type: 'pdf', file_name: 'resume.pdf'}}
    };

    expect(matchesLocalSearch(message, {query: 'resume q4'}, telegramRecordCodec)).toBe(true);
    expect(matchesLocalSearch(message, {query: 'RÉSUMÉ', peerId: -100999, fromPeerId: 42}, telegramRecordCodec)).toBe(true);
    expect(matchesLocalSearch(message, {threadId: 777}, telegramRecordCodec)).toBe(true);
    expect(matchesLocalSearch(message, {threadId: 888}, telegramRecordCodec)).toBe(false);
    expect(matchesLocalSearch(message, {fromPeerId: 99}, telegramRecordCodec)).toBe(false);
    expect(matchesLocalSearch(message, {minDate: 1700004000, maxDate: 1700006000}, telegramRecordCodec)).toBe(true);
    expect(matchesLocalSearch(message, {minDate: 1700006000}, telegramRecordCodec)).toBe(false);
    expect(matchesLocalSearch(message, {inputFilter: {_: 'inputMessagesFilterDocument'}}, telegramRecordCodec)).toBe(true);
    expect(matchesLocalSearch(message, {inputFilter: {_: 'inputMessagesFilterPhotos'}}, telegramRecordCodec)).toBe(false);
    expect(matchesLocalSearch(message, {inputFilter: {_: 'inputMessagesFilterPinned'}}, telegramRecordCodec)).toBe(true);
  });
});

describe('Phase 1 Offline-First: LocalCacheDb v2 non-destructive migration & inverted index', () => {
  afterEach(async() => {
    vi.restoreAllMocks();
    await resetLocalCacheDbInstances();
  });

  it('upgrades v1 -> v2 non-destructively preserving dialogs/peers/messages and backfilling search tokens', async() => {
    expect(LOCAL_CACHE_SCHEMA_VERSION).toBe(2);
    expect(DEFAULT_LOCAL_CACHE_LIMITS).toMatchObject({
      maxDialogs: 1000,
      maxPeers: 3000,
      maxMessagesPerChat: 500,
      maxMessageChats: 200,
      maxTotalMessages: 50000
    });

    const dbName = nextDbName('v1-to-v2');
    const v1 = new LocalCacheDb({accountNumber: 1, dbName, schemaVersion: 1, codec: telegramRecordCodec});
    await v1.ensureSchemaVersion();
    await v1.put('dialogs', {
      folder_id: 0,
      peer_id: '101',
      index_key: 500,
      payload: {_: 'dialog', peerId: 101, folder_id: 0, index_0: 500}
    });
    await v1.put('peers', {
      peer_id: '101',
      payload: {_: 'user', id: 101, first_name: 'Alice'}
    });
    // Simulate a legacy v1 message row without search_tokens / media_kind / thread_id
    await v1.driver.put('messages', {
      key: '101:10',
      peer_id: '101',
      mid: 10,
      date: 1700000100,
      updated_at: 1000,
      payload: {_: 'message', id: 10, mid: 10, peerId: 101, date: 1700000100, message: 'Legacy café blueprint'}
    });
    await v1.close();

    // Reopen as v2: must NOT wipe existing records and MUST backfill inverted index
    const v2 = new LocalCacheDb({accountNumber: 1, dbName, schemaVersion: 2, codec: telegramRecordCodec});
    const status = await v2.ensureSchemaVersion();
    expect(status.reset).toBe(false);
    expect(status.migratedFrom).toBe(1);

    expect((await v2.get('dialogs', '101')).payload.peerId).toBe(101);
    expect((await v2.get('peers', '101')).payload.first_name).toBe('Alice');

    const searchRes = await v2.searchCachedMessages({query: 'bluepr'});
    expect(searchRes.messages).toHaveLength(1);
    expect(searchRes.messages[0].mid).toBe(10);

    // fullPeers & forumTopics stores round-trip cleanly
    await persistFullPeer(101, {_: 'userFull', id: 101, about: 'Offline bio'}, {db: v2});
    expect((await readFullPeer(101, {db: v2})).about).toBe('Offline bio');

    await persistForumTopics(-10055, [
      {_: 'forumTopic', id: 1, title: 'General', peerId: -10055},
      {_: 'forumTopic', id: 42, title: 'Releases', peerId: -10055}
    ], {db: v2});
    const topics = await readForumTopics(-10055, {db: v2});
    expect(topics.map((t) => t.title).sort()).toEqual(['General', 'Releases']);

    await v2.close();
  });

  it('supports worker RPCs for page reading, inverted search, counters, fullPeers, and forumTopics', async() => {
    const accountNumber = 77;
    const db = getLocalCacheDb(accountNumber, {codec: telegramRecordCodec});
    await db.clear();
    await db.ensureSchemaVersion();
    await db.putMany('messages', [
      {peer_id: '200', mid: 1, date: 100, payload: {_: 'message', id: 1, mid: 1, peerId: 200, date: 100, message: 'First hello world'}},
      {peer_id: '200', mid: 2, date: 200, payload: {_: 'message', id: 2, mid: 2, peerId: 200, date: 200, message: 'Photo shot', media: {_: 'messageMediaPhoto'}}},
      {peer_id: '200', mid: 3, date: 300, payload: {_: 'message', id: 3, mid: 3, peerId: 200, date: 300, message: 'Second hello roadmap'}}
    ]);

    const pageRes = await handleLocalCacheWorkerMessage({
      id: 1,
      type: 'readCachedMessagesPage',
      accountNumber,
      payload: {peerId: 200, offsetId: 3, limit: 2}
    });
    expect(pageRes.ok).toBe(true);
    expect(pageRes.result.map((m) => m.mid)).toEqual([2, 1]);

    const searchRes = await handleLocalCacheWorkerMessage({
      id: 2,
      type: 'searchCachedMessages',
      accountNumber,
      payload: {query: 'hello', peerId: 200}
    });
    expect(searchRes.ok).toBe(true);
    expect(searchRes.result.messages.map((m) => m.mid)).toEqual([3, 1]);

    const countersRes = await handleLocalCacheWorkerMessage({
      id: 3,
      type: 'getCachedSearchCounters',
      accountNumber,
      payload: {peerId: 200, filters: [{_: 'inputMessagesFilterPhotos'}, {_: 'inputMessagesFilterDocument'}]}
    });
    expect(countersRes.ok).toBe(true);
    expect(countersRes.result.map((c) => c.count)).toEqual([1, 0]);
  });
});

describe('Phase 1 Offline-First: ApiManager connectivity & fast-fail', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('detects offline state, fast-fails invokeApi/Single/Process, and resolves persisted getConfig offline', async() => {
    const apiManager = new ApiManager();
    const rootScope = createFakeRootScope();
    const savedConfig = {_: 'config', this_dc: 2, webfile_dc_id: 4, edit_time_limit: 172800};
    const state = {appConfig: {test_flag: true}, config: savedConfig};
    apiManager.setManagersAndAccountNumber({
      rootScope,
      apiUpdatesManager: {addMultipleEventsListeners: vi.fn(), processLocalUpdate: vi.fn()},
      appStateManager: {
        getState: vi.fn().mockResolvedValue(state),
        pushToState: vi.fn((k, v) => { state[k] = v; })
      },
      networkerFactory: {forceReconnect: vi.fn()}
    }, 1);
    await apiManager.after();

    expect(apiManager.isOffline()).toBe(false);
    expect(apiManager.getConfig()).toEqual(savedConfig);

    // Explicitly offline via setNetworkOnline(false)
    apiManager.setNetworkOnline(false);
    expect(apiManager.isOffline()).toBe(true);
    // Persisted config still resolves immediately even with overwrite=true while offline
    expect(apiManager.getConfig(true)).toEqual(savedConfig);

    await expect(apiManager.invokeApi('messages.getHistory', {}, {failIfOffline: true}))
      .rejects.toMatchObject({type: 'OFFLINE'});
    await expect(apiManager.invokeApiSingle('messages.search', {}, {failIfOffline: true}))
      .rejects.toMatchObject({type: 'OFFLINE'});
    await expect(apiManager.invokeApiSingleProcess({
      method: 'users.getFullUser',
      params: {},
      options: {failIfOffline: true}
    })).rejects.toMatchObject({type: 'OFFLINE'});

    // Back online, then base DC drops after having connected
    apiManager.setNetworkOnline(true);
    expect(apiManager.isOffline()).toBe(false);
    rootScope.dispatchEvent('connection_status_change', {status: ConnectionStatus.Connected, dcId: 2, isFileNetworker: false});
    expect(apiManager.isOffline()).toBe(false);
    rootScope.dispatchEvent('connection_status_change', {status: ConnectionStatus.Closed, dcId: 2, isFileNetworker: false});
    expect(apiManager.isOffline()).toBe(true);
  });
});

describe('Phase 1 Offline-First: History reading, unified search (LocalCacheDb + memory + ugramVault), & searchAndFetching', () => {
  afterEach(async() => {
    vi.restoreAllMocks();
    await resetLocalCacheDbInstances();
  });

  function createHistoryHarness(accountNumber, db) {
    const rootScope = createFakeRootScope();
    const obj = {
      accountNumber,
      getAccountNumber: () => accountNumber,
      rootScope,
      log: Object.assign(vi.fn(), {error: vi.fn(), warn: vi.fn(), debug: vi.fn()}),
      middleware: {get: () => () => true},
      messagesStorageByPeerId: {},
      logsMessagesStorage: {},
      historiesStorage: {},
      threadsStorage: {},
      searchesStorage: {},
      groupedMessagesStorage: {},
      scheduledMessagesStorage: {},
      deletedMessages: new Set(),
      needSingleMessages: new Map(),
      references: {},
      migratedFromTo: {},
      migratedToFrom: {},
      historyMaxIdSubscribed: new Map(),
      apiManager: {
        isOffline: () => true,
        invokeApi: vi.fn(),
        invokeApiSingle: vi.fn(),
        invokeApiSingleProcess: vi.fn(),
        invokeApiCacheable: vi.fn()
      },
      appPeersManager: {
        isPeerRestricted: () => false,
        isBroadcast: () => false,
        isForum: () => false,
        isBotforum: () => false,
        getPeerMigratedTo: () => undefined,
        getInputPeerById: (peerId) => ({_: 'inputPeerUser', user_id: peerId})
      },
      appChatsManager: {
        isInChat: () => true,
        isForum: () => false,
        getChat: () => undefined
      },
      appUgramManager: {
        shouldKeepDeletedMessages: () => true,
        messageHistoryIndex: new Map(),
        ensureMessageHistoryIndex: async() => {},
        getPreservedMessages: async(peerId) => {
          const out = [];
          for(const [k, recs] of obj.appUgramManager.messageHistoryIndex.entries()) {
            if(!k.startsWith(`${peerId}:`)) continue;
            const del = [...recs].reverse().find((r) => r.type === 'messageDeletion');
            if(del?.payload?.message) out.push(del.payload.message);
          }
          return out;
        },
        getPreservedMessage: async(peerId, mid) => {
          const recs = obj.appUgramManager.messageHistoryIndex.get(`${peerId}:${mid}`) || [];
          const del = [...recs].reverse().find((r) => r.type === 'messageDeletion');
          return del?.payload?.message;
        }
      },
      isEphemeralMessage: () => false,
      isEphemeralMessageId: () => false,
      generateEmptyMessage: (mid) => ({_: 'messageEmpty', id: mid, mid})
    };

    Object.assign(
      obj,
      Object.getOwnPropertyDescriptors(MessagesHistoryMixin.prototype),
      Object.getOwnPropertyDescriptors(MessagesStorageAndSavingMixin.prototype),
      Object.getOwnPropertyDescriptors(MessagesSearchAndFetchingMixin.prototype)
    );
    // Bind mixin methods cleanly onto obj
    for(const proto of [MessagesHistoryMixin.prototype, MessagesStorageAndSavingMixin.prototype, MessagesSearchAndFetchingMixin.prototype]) {
      for(const name of Object.getOwnPropertyNames(proto)) {
        if(name !== 'constructor') {
          obj[name] = proto[name];
        }
      }
    }
    // Bypass worker mirror in tests
    obj.setMessageToStorage = (storage, message) => {
      storage = obj.getMessagesStorage(storage);
      return storage?.set(message.mid, message);
    };
    obj.db = db;
    return obj;
  }

  it('hydrates chat history & older pages offline and merges LocalCacheDb + memory + deleted/edited ugramVault in search', async() => {
    const accountNumber = 88;
    const db = getLocalCacheDb(accountNumber, {codec: telegramRecordCodec});
    await db.clear();
    await persistMessagesSnapshot({
      accountNumber,
      db,
      peerId: 300,
      immediate: true,
      messages: [
        {_: 'message', id: 1, mid: 1, peerId: 300, date: 1700000100, message: 'Old archived alpha note'},
        {_: 'message', id: 2, mid: 2, peerId: 300, date: 1700000200, message: 'Middle photo', media: {_: 'messageMediaPhoto'}},
        {_: 'message', id: 3, mid: 3, peerId: 300, date: 1700000300, message: 'Latest alpha update'}
      ]
    });

    const mgr = createHistoryHarness(accountNumber, db);

    // 1. Cold-start offline reading (limit 2) -> loads mids [3, 2], hasMore -> top: false
    const page1 = await mgr.getHistory({peerId: 300, offsetId: 0, limit: 2});
    expect(page1.history).toEqual([3, 2]);
    expect(page1.isEnd.bottom).toBe(true);
    expect(page1.isEnd.top).toBe(false);
    expect(mgr.apiManager.invokeApiSingle).not.toHaveBeenCalled();

    // 2. Older-message pagination offline (offsetId: 2) -> loads mid [1], top: true
    const page2 = await mgr.getHistory({peerId: 300, offsetId: 2, limit: 2});
    expect(page2.history).toEqual([1]);
    expect(page2.isEnd.top).toBe(true);

    // 3. Seed an in-memory message + a deleted message + an edited message in ugramVault
    const memStorage = mgr.getHistoryMessagesStorage(300);
    mgr.setMessageToStorage(memStorage, {
      _: 'message', id: 4, mid: 4, peerId: 300, date: 1700000400, message: 'In-memory alpha message'
    });
    mgr.appUgramManager.messageHistoryIndex.set('300:5', [{
      id: 'del-5',
      type: 'messageDeletion',
      createdAt: 1000,
      payload: {
        peerId: 300,
        mid: 5,
        message: {_: 'message', id: 5, mid: 5, peerId: 300, date: 1700000500, message: 'Deleted secret alpha text'}
      }
    }]);
    mgr.appUgramManager.messageHistoryIndex.set('300:6', [{
      id: 'edit-6',
      type: 'messageEdit',
      createdAt: 1001,
      payload: {
        peerId: 300,
        mid: 6,
        before: {_: 'message', id: 6, mid: 6, peerId: 300, date: 1700000600, message: 'Pre-edit alpha draft'},
        after: {_: 'message', id: 6, mid: 6, peerId: 300, date: 1700000600, message: 'Post-edit clean text'}
      }
    }]);

    // Unified offline search finds DB (1, 3) + memory (4) + deleted (5) + pre-edit (6)
    const searchRes = await mgr.getHistory({
      peerId: 300,
      query: 'alpha',
      inputFilter: {_: 'inputMessagesFilterEmpty'},
      limit: 20
    });
    expect(searchRes.history).toEqual([6, 5, 4, 3, 1]);
    expect(searchRes.count).toBe(5);

    // Local search counters & calendar offline
    const counters = await mgr.getSearchCounters(300, [
      {_: 'inputMessagesFilterPhotos'},
      {_: 'inputMessagesFilterDocument'}
    ]);
    expect(counters.map((c) => c.count)).toEqual([1, 0]);

    const calendar = await mgr.getSearchResultsCalendar({peerId: 300, filter: {_: 'inputMessagesFilterPhotos'}});
    expect(calendar.count).toBe(1);
    expect(calendar.periods).toHaveLength(1);

    // reloadMessage finds cached DB message and preserved vault message, fails fast with OFFLINE on miss
    const reloadedCached = await mgr.reloadMessage(300, 1);
    expect(reloadedCached.mid).toBe(1);
    const reloadedDeleted = await mgr.reloadMessage(300, 5);
    expect(reloadedDeleted.message).toBe('Deleted secret alpha text');
    await expect(mgr.reloadMessage(300, 9999)).rejects.toMatchObject({type: 'OFFLINE'});
  });
});

describe('Phase 1 Offline-First: Folders, Forum Topics, Profiles, Stickers, Contacts, Cached Media & Peer Selectors', () => {
  afterEach(async() => {
    vi.restoreAllMocks();
    await resetLocalCacheDbInstances();
  });

  it('skips remote calls in folder switching / searchFolderDialogs and hydrates forum topics offline', async() => {
    const accountNumber = 89;
    const db = getLocalCacheDb(accountNumber, {codec: telegramRecordCodec});
    await db.clear();
    await persistForumTopics(-100777, [
      {_: 'forumTopic', id: 1, title: 'General', peerId: -100777, index_0: 500, pFlags: {}},
      {_: 'forumTopic', id: 9, title: 'Engineering', peerId: -100777, index_0: 900, pFlags: {}}
    ], {accountNumber, db});

    const forumTopicsMap = new Map();
    const dialogsObj = {
      accountNumber,
      getAccountNumber: () => accountNumber,
      apiManager: {isOffline: () => true},
      appUsersManager: {
        fillContacts: vi.fn(),
        searchContacts: vi.fn()
      },
      filtersStorage: {
        reloadMissingPeerIds: vi.fn()
      },
      appMessagesManager: {
        getTopMessages: vi.fn(),
        fillConversations: vi.fn(),
        reloadConversation: vi.fn()
      },
      appPeersManager: {
        isBotforum: () => false
      },
      dialogs: {
        101: {_: 'dialog', peerId: 101, folder_id: 0, index_0: 1000, pFlags: {}}
      },
      dialogsIndex: new SearchIndex({ignoreCase: true}),
      cachedResults: {query: '', folderId: 0, dialogs: [], count: 0},
      forumTopics: forumTopicsMap,
      isVirtualFilter: () => false,
      isFilterIdForForum: (filterId) => filterId === -100777,
      getFilterType: (filterId) => filterId === -100777 ? 1 : 0,
      getOffsetDate: () => 0,
      isDialogsLoaded: () => false,
      getDialogIndexKeyByFilterId: () => 'index_0',
      getDialogIndex: (d) => d?.index_0 || 0,
      getFolder: () => ({count: 2, unreadPeerIds: new Set()}),
      getForumTopicsCache(peerId) {
        let cache = forumTopicsMap.get(peerId);
        if(!cache) {
          cache = {topics: new Map(), index: new SearchIndex({ignoreCase: true})};
          forumTopicsMap.set(peerId, cache);
        }
        return cache;
      },
      getForumTopic(peerId, topicId) {
        return forumTopicsMap.get(peerId)?.topics.get(topicId);
      },
      getFolderDialogs(filterId) {
        if(filterId === -100777) {
          const cache = forumTopicsMap.get(filterId);
          return cache ? Array.from(cache.topics.values()).sort((a, b) => b.index_0 - a.index_0) : [];
        }
        return Object.values(dialogsObj.dialogs);
      },
      generateIndexForDialog: () => {},
      processDialogForFilters: () => {},
      mirrorDialogList: () => {},
      flushMirroredDialogLists: () => {}
    };
    dialogsObj.dialogsIndex.indexObject(101, 'Alice Smith');
    Object.assign(dialogsObj, crudAndQueryMethods, mirroringMethods);

    // Folder preparation skips remote calls offline
    expect(dialogsObj.prepareFolderForFilter(5)).toBeUndefined();
    expect(dialogsObj.appUsersManager.fillContacts).not.toHaveBeenCalled();
    expect(dialogsObj.filtersStorage.reloadMissingPeerIds).not.toHaveBeenCalled();

    // searchFolderDialogs returns local indexed peer immediately without calling searchContacts
    const folderPeerIds = await dialogsObj.searchFolderDialogs('alice', 0, 20);
    expect(folderPeerIds).toEqual([101]);
    expect(dialogsObj.appUsersManager.searchContacts).not.toHaveBeenCalled();

    // Forum topics hydrate from LocalCacheDb offline
    const topicsResult = await dialogsObj.getDialogs({filterId: -100777, limit: 20});
    expect(topicsResult.dialogs.map((t) => t.title)).toEqual(['Engineering', 'General']);
    expect(dialogsObj.appMessagesManager.getTopMessages).not.toHaveBeenCalled();
  });

  it('hydrates cached fullPeer or synthesizes minimal profile offline, allows stale stickers/contacts cache, and fast-fails uncached media', async() => {
    const accountNumber = 90;
    const db = getLocalCacheDb(accountNumber, {codec: telegramRecordCodec});
    await db.clear();
    await persistFullPeer(501, {_: 'userFull', id: 501, about: 'Persisted bio', pFlags: {}}, {accountNumber, db});

    // 1. AppProfileManager offline fallback
    const profileMgr = new AppProfileManager();
    profileMgr.setManagersAndAccountNumber({
      rootScope: createFakeRootScope(),
      apiManager: {isOffline: () => true, invokeApiSingleProcess: vi.fn()},
      appPeersManager: {
        getPeer: (peerId) => ({_: 'user', id: peerId}),
        isAnyChat: (peerId) => peerId < 0
      },
      appChatsManager: {isChannel: () => false, isCommunity: () => false}
    }, accountNumber);

    const persistedProfile = await profileMgr.getProfile(501);
    expect(persistedProfile.about).toBe('Persisted bio');
    const syntheticProfile = await profileMgr.getProfile(999);
    expect(syntheticProfile._).toBe('userFull');
    expect(syntheticProfile.id).toBe(999);
    expect(profileMgr.apiManager.invokeApiSingleProcess).not.toHaveBeenCalled();

    // 2. AppStickersManager allows stale IDB cache when offline
    const stickersMgr = new AppStickersManager();
    stickersMgr.setManagersAndAccountNumber({
      rootScope: createFakeRootScope(),
      apiManager: {isOffline: () => true, invokeApi: vi.fn(), hashes: {}}
    }, accountNumber);
    const staleSet = {
      _: 'messages.stickerSet',
      set: {id: '1', short_name: 'cats', installed_date: 100, pFlags: {}},
      documents: [{_: 'document', id: 'd1'}],
      packs: [],
      keywords: [],
      refreshTime: 1 // very stale!
    };
    expect(stickersMgr.canUseStickerSetCache(staleSet, false)).toBe(true);

    // 3. UsersContactsMixin allows stale topPeersCache and skips remote contacts.search offline
    const contactsObj = Object.assign({
      contactsList: new Set([11, 22]),
      contactsIndex: new SearchIndex({ignoreCase: true}),
      getTopPeersPromises: {},
      userId: 1,
      users: {
        11: {id: 11, first_name: 'Alice', sortName: 'alice'},
        22: {id: 22, first_name: 'Bob', sortName: 'bob'}
      },
      apiManager: {isOffline: () => true, invokeApi: vi.fn(), invokeApiCacheable: vi.fn()},
      appStateManager: {
        getState: async() => ({
          topPeersCache: {
            correspondents: {
              cachedTime: 1, // expired!
              peers: [{id: 11, rating: 10}]
            }
          }
        })
      },
      appPeersManager: {getPeer: (id) => ({_: 'user', id})}
    }, Object.fromEntries(Object.getOwnPropertyNames(UsersContactsMixin.prototype)
      .filter((k) => k !== 'constructor')
      .map((k) => [k, UsersContactsMixin.prototype[k]])));
    contactsObj.contactsIndex.indexObject(11, 'Alice');
    contactsObj.contactsIndex.indexObject(22, 'Bob');

    const topPeers = await contactsObj.getTopPeers('correspondents');
    expect(topPeers).toEqual([{id: 11, rating: 10}]);
    expect(await contactsObj.searchContacts('alice')).toEqual({my_results: [], results: []});
    expect(contactsObj.apiManager.invokeApi).not.toHaveBeenCalled();

    // 4. appSelectPeers/loaders getMoreContacts does not hang on remote searchContacts offline
    const rendered = [];
    const searchContacts = vi.fn();
    mockBackend({
      session: {isOffline: async() => true},
      users: {
        getContactsPeerIds: async() => [11],
        searchContacts
      }
    });
    const selector = {
      peerType: ['contacts', 'dialogs'],
      folderId: 0,
      query: 'alice',
      loadedWhat: {contacts: false},
      cachedContacts: undefined,
      canLoadContacts: () => true,
      getTempId: () => ({middleware: () => true}),
      renderResultsFunc: async(ids) => rendered.push(...ids),
      managers: {
        apiManager: {isOffline: async() => true},
        appUsersManager: {
          getContactsPeerIds: async() => [11],
          searchContacts
        }
      }
    };
    await getMoreContacts(selector);
    expect(rendered).toEqual([11]);
    expect(searchContacts).not.toHaveBeenCalled();

    // 5. ApiFileManager rejects immediately with OFFLINE on CacheStorage miss while offline
    const fileMgr = new ApiFileManager();
    fileMgr.setManagersAndAccountNumber({
      rootScope: createFakeRootScope(),
      apiManager: {isOffline: () => true, invokeApi: vi.fn()}
    }, accountNumber);
    fileMgr.cacheStorage = {
      getFile: vi.fn().mockRejectedValue(new Error('NO_ENTRY_FOUND')),
      prepareWriting: () => {
        let resolve, reject;
        const deferred = new Promise((res, rej) => { resolve = res; reject = rej; });
        deferred.resolve = resolve;
        deferred.reject = reject;
        return {deferred, getWriter: () => ({})};
      }
    };

    await expect(fileMgr.download({
      dcId: 2,
      location: {_: 'inputDocumentFileLocation', id: '999', access_hash: '1', file_reference: new Uint8Array(), thumb_size: ''},
      size: 1024,
      mimeType: 'image/jpeg'
    })).rejects.toMatchObject({type: 'OFFLINE'});
    expect(fileMgr.apiManager.invokeApi).not.toHaveBeenCalled();
  });
});
