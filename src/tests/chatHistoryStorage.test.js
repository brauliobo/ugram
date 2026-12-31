import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('@lib/mainWorker/mainMessagePort', () => ({
  default: {
    getInstance: () => ({invokeVoid: vi.fn()})
  }
}));

import copy from '@helpers/object/copy';
import {SETTINGS_INIT} from '@config/state';
import {RootScope} from '@lib/rootScope';
import {MessagesStorageAndSavingMixin} from '@lib/appManagers/messages/storageAndSaving';
import AppUgramManager from '@/ugram/appManagers/appUgramManager';
import LocalVault from '@/ugram/storage/localVault';
import {
  LocalCacheDb,
  applyQueryFilterAndSort,
  clearAccountLocalCache,
  clearCachedPeerMessages,
  countCachedPeerMessages,
  createChatHistoryDownloader,
  deleteCachedPeerMessagesByMids,
  flushPendingSnapshots,
  getLocalCacheDb,
  isProtectedHistoryPeer,
  persistMessagesSnapshot,
  readCachedMessages,
  registerLocalCacheDriver,
  resetLocalCacheDbInstances,
  setDefaultLocalCacheDriver,
  setProtectedHistoryPeers,
  unregisterLocalCacheDriver
} from '@/ugram/storage';
import {selectMessageKeysToPrune} from '@/ugram/storage/offlineSearch';
import {handleLocalCacheWorkerMessage} from '@/ugram/storage/localCache.worker';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createMemoryDriver(name = 'testmem') {
  const tables = {
    dialogs: new Map(),
    peers: new Map(),
    messages: new Map(),
    meta: new Map(),
    fullPeers: new Map(),
    forumTopics: new Map()
  };
  const keyField = (table) => (table === 'dialogs' || table === 'peers' || table === 'fullPeers' ? 'peer_id' : 'key');

  return {
    name,
    tables,
    async put(table, record) {
      tables[table].set(String(record[keyField(table)]), record);
    },
    async putMany(table, records) {
      for(const record of records) {
        tables[table].set(String(record[keyField(table)]), record);
      }
    },
    async get(table, key) {
      return tables[table].get(String(key));
    },
    async getAll(table) {
      return Array.from(tables[table].values());
    },
    async count(table, indexName, key) {
      if(indexName === 'by_peer_id' && key !== undefined) {
        let n = 0;
        for(const row of tables[table].values()) {
          if(row.peer_id === String(key)) ++n;
        }
        return n;
      }
      return tables[table].size;
    },
    async delete(table, key) {
      tables[table].delete(String(key));
    },
    async deleteMany(table, keys) {
      for(const key of keys) {
        tables[table].delete(String(key));
      }
    },
    async clear(table) {
      if(table) {
        tables[table].clear();
      } else {
        Object.values(tables).forEach((m) => m.clear());
      }
    },
    async query(table, options) {
      return applyQueryFilterAndSort(Array.from(tables[table].values()), options);
    },
    async close() {}
  };
}

function createMemoryVaultStorage() {
  const persisted = new Map();
  const cache = {};
  return {
    persisted,
    getCache: () => cache,
    get: async(key) => persisted.get(key),
    set: async(obj) => {
      for(const key in obj) {
        cache[key] = copy(obj[key]);
        persisted.set(key, copy(obj[key]));
      }
    },
    delete: async(key) => {
      delete cache[key];
      persisted.delete(key);
    },
    getAllEntries: async() => Array.from(persisted.entries()).map(([k, v]) => [k, copy(v)]),
    getAllKeys: async() => Array.from(persisted.keys())
  };
}

function makeMessage(peerId, mid, date = 1000 + mid, text = `msg ${mid}`) {
  return {
    _: 'message',
    id: mid,
    mid,
    peerId,
    date,
    message: text
  };
}

describe('Per-chat history storage, protection, deletion & full-history download', () => {
  afterEach(async() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    await clearAccountLocalCache(1);
    await clearAccountLocalCache(2);
    setDefaultLocalCacheDriver('idb');
    unregisterLocalCacheDriver('testmem');
    await resetLocalCacheDbInstances();
  });

  describe('Protected peers & LocalCacheDb per-peer message operations', () => {
    it('selectMessageKeysToPrune never prunes protected peers and excludes them from caps', () => {
      const messages = [];
      // Protected peer has 10 old messages (updated_at: 100)
      for(let i = 1; i <= 10; ++i) {
        messages.push({key: `-2348018607:${i}`, peer_id: '-2348018607', mid: i, date: i, updated_at: 100});
      }
      // Unprotected peer A (most recent) has 4 messages
      for(let i = 1; i <= 4; ++i) {
        messages.push({key: `101:${i}`, peer_id: '101', mid: i, date: 100 + i, updated_at: 500});
      }
      // Unprotected peer B (older) has 3 messages
      for(let i = 1; i <= 3; ++i) {
        messages.push({key: `202:${i}`, peer_id: '202', mid: i, date: 50 + i, updated_at: 300});
      }

      const toDelete = selectMessageKeysToPrune(messages, {
        maxMessageChats: 1,
        maxMessagesPerChat: 2,
        maxTotalMessages: 2,
        protectedPeerIds: ['-2348018607']
      });

      // Protected peer's 10 messages are completely untouched; peer 202 (all 3) and oldest 2 of peer 101 are pruned
      expect(toDelete.some((k) => k.startsWith('-2348018607:'))).toBe(false);
      expect(toDelete).toContain('202:1');
      expect(toDelete).toContain('202:2');
      expect(toDelete).toContain('202:3');
      expect(toDelete).toContain('101:1');
      expect(toDelete).toContain('101:2');
      expect(toDelete).not.toContain('101:3');
      expect(toDelete).not.toContain('101:4');
    });

    it('protected peers survive LocalCacheDb.prune() under tight maxMessageChats, maxMessagesPerChat, and maxTotalMessages caps', async() => {
      const driver = createMemoryDriver();
      const db = new LocalCacheDb({
        accountNumber: 1,
        driver,
        limits: {
          maxMessageChats: 1,
          maxMessagesPerChat: 2,
          maxTotalMessages: 2
        }
      });
      await db.ensureSchemaVersion();
      db.setProtectedPeers(['-999']);

      const protectedMsgs = [];
      for(let i = 1; i <= 8; ++i) {
        protectedMsgs.push({peer_id: '-999', mid: i, date: i, updated_at: 10, payload: makeMessage(-999, i, i)});
      }
      const chat1Msgs = [];
      for(let i = 1; i <= 5; ++i) {
        chat1Msgs.push({peer_id: '101', mid: i, date: 100 + i, updated_at: 500, payload: makeMessage(101, i, 100 + i)});
      }
      const chat2Msgs = [];
      for(let i = 1; i <= 4; ++i) {
        chat2Msgs.push({peer_id: '202', mid: i, date: 50 + i, updated_at: 200, payload: makeMessage(202, i, 50 + i)});
      }
      await db.putMany('messages', [...protectedMsgs, ...chat1Msgs, ...chat2Msgs]);

      const pruneRes = await db.prune();
      expect(pruneRes.prunedMessages).toBe(7); // 4 from chat 202 + 3 oldest from chat 101
      expect(await db.countPeerMessages(-999)).toBe(8);
      expect(await db.countPeerMessages(101)).toBe(2);
      expect(await db.countPeerMessages(202)).toBe(0);
    });

    it('supports countCachedPeerMessages, deleteCachedPeerMessagesByMids, and clearCachedPeerMessages including pending queue purge', async() => {
      const driver = createMemoryDriver();
      const db = new LocalCacheDb({accountNumber: 1, driver});
      await db.ensureSchemaVersion();

      await persistMessagesSnapshot({
        accountNumber: 1,
        peerId: 555,
        messages: [makeMessage(555, 1), makeMessage(555, 2), makeMessage(555, 3), makeMessage(555, 4)],
        db,
        immediate: true
      });
      await persistMessagesSnapshot({
        accountNumber: 1,
        peerId: 666,
        messages: [makeMessage(666, 10), makeMessage(666, 11)],
        db,
        immediate: true
      });

      expect(await countCachedPeerMessages({accountNumber: 1, peerId: 555, db})).toBe(4);
      expect(await countCachedPeerMessages({accountNumber: 1, peerId: 666, db})).toBe(2);

      // Enqueue pending (unflushed) message 5 for peer 555 and delete mids [2, 5, 999]
      persistMessagesSnapshot({
        accountNumber: 1,
        peerId: 555,
        messages: [makeMessage(555, 5)],
        db,
        immediate: false
      });

      const deletedByMid = await deleteCachedPeerMessagesByMids({
        accountNumber: 1,
        peerId: 555,
        mids: [2, 5, 999],
        db
      });
      // Only mid 2 existed in DB (mid 5 was purged from pending queue before write; 999 didn't exist)
      expect(deletedByMid).toBe(1);

      // Flushing pending snapshots must NOT revive mid 5
      await flushPendingSnapshots(1, db);
      expect(await countCachedPeerMessages({accountNumber: 1, peerId: 555, db})).toBe(3);
      const remaining = await readCachedMessages({accountNumber: 1, peerId: 555, db});
      expect(remaining.map((m) => m.mid).sort((a, b) => a - b)).toEqual([1, 3, 4]);

      // Enqueue pending message 6 then clear entire peer 555
      persistMessagesSnapshot({
        accountNumber: 1,
        peerId: 555,
        messages: [makeMessage(555, 6)],
        db,
        immediate: false
      });
      const cleared = await clearCachedPeerMessages({accountNumber: 1, peerId: 555, db});
      expect(cleared).toBe(3);
      await flushPendingSnapshots(1, db);

      expect(await countCachedPeerMessages({accountNumber: 1, peerId: 555, db})).toBe(0);
      // Other peer untouched
      expect(await countCachedPeerMessages({accountNumber: 1, peerId: 666, db})).toBe(2);
    });

    it('handles setProtectedPeers, countPeerMessages, deletePeerMessagesByMids, and clearPeerMessages in worker protocol', async() => {
      const driver = createMemoryDriver();
      registerLocalCacheDriver('testmem', () => driver);
      setDefaultLocalCacheDriver('testmem');

      const db = getLocalCacheDb(1);
      await db.ensureSchemaVersion();
      await db.putMany('messages', [
        {peer_id: '777', mid: 1, date: 100, payload: makeMessage(777, 1, 100)},
        {peer_id: '777', mid: 2, date: 200, payload: makeMessage(777, 2, 200)},
        {peer_id: '777', mid: 3, date: 300, payload: makeMessage(777, 3, 300)}
      ]);

      const protectRes = await handleLocalCacheWorkerMessage({
        id: 1,
        type: 'setProtectedPeers',
        accountNumber: 1,
        payload: {peerIds: [777]}
      });
      expect(protectRes.ok).toBe(true);
      expect(protectRes.result).toEqual(['777']);

      const countRes = await handleLocalCacheWorkerMessage({
        id: 2,
        type: 'countPeerMessages',
        accountNumber: 1,
        payload: {peerId: 777}
      });
      expect(countRes.ok).toBe(true);
      expect(countRes.result).toBe(3);

      const delMidRes = await handleLocalCacheWorkerMessage({
        id: 3,
        type: 'deletePeerMessagesByMids',
        accountNumber: 1,
        payload: {peerId: 777, mids: [2]}
      });
      expect(delMidRes.ok).toBe(true);
      expect(delMidRes.result).toBe(1);

      const clearRes = await handleLocalCacheWorkerMessage({
        id: 4,
        type: 'clearPeerMessages',
        accountNumber: 1,
        payload: {peerId: 777}
      });
      expect(clearRes.ok).toBe(true);
      expect(clearRes.result).toBe(2);
    });

    it('persistMessagesSnapshot does not slice protected peers to 500 and storageAndSaving passes Infinity', async() => {
      const driver = createMemoryDriver();
      const db = new LocalCacheDb({accountNumber: 1, driver});
      await db.ensureSchemaVersion();

      await setProtectedHistoryPeers({accountNumber: 1, peerIds: ['-5000'], db});
      expect(isProtectedHistoryPeer(-5000, 1)).toBe(true);
      expect(isProtectedHistoryPeer(123, 1)).toBe(false);

      const many = [];
      for(let i = 1; i <= 620; ++i) {
        many.push(makeMessage(-5000, i, 1000 + i));
      }
      await persistMessagesSnapshot({
        accountNumber: 1,
        peerId: -5000,
        messages: many,
        db,
        immediate: true
      });
      expect(await db.countPeerMessages(-5000)).toBe(620);

      // Unprotected peer still caps at 500 by default
      const unprotectedMany = [];
      for(let i = 1; i <= 550; ++i) {
        unprotectedMany.push(makeMessage(123, i, 1000 + i));
      }
      await persistMessagesSnapshot({
        accountNumber: 1,
        peerId: 123,
        messages: unprotectedMany,
        db,
        immediate: true
      });
      expect(await db.countPeerMessages(123)).toBe(500);

      // Verify MessagesStorageAndSavingMixin respects protected peers with > 500 messages
      registerLocalCacheDriver('testmem', () => createMemoryDriver());
      setDefaultLocalCacheDriver('testmem');
      await setProtectedHistoryPeers({accountNumber: 2, peerIds: ['-8000']});
      const mixin = new MessagesStorageAndSavingMixin();
      mixin.getAccountNumber = () => 2;
      const batch = [];
      for(let i = 1; i <= 525; ++i) {
        batch.push(makeMessage(-8000, i, 2000 + i));
      }
      mixin.persistMessagesToLocalCache(batch, -8000);
      await flushPendingSnapshots(2);
      expect(await countCachedPeerMessages({accountNumber: 2, peerId: -8000})).toBe(525);
    });
  });

  describe('AppUgramManager per-chat history controls', () => {
    it('persists keepFullHistoryPeers, syncs on startup, reports stats, and clears edits/deletions/cache', async() => {
      const driver = createMemoryDriver();
      registerLocalCacheDriver('testmem', () => driver);
      setDefaultLocalCacheDriver('testmem');

      const vaultStorage = createMemoryVaultStorage();
      const rootScope = new RootScope();
      const events = [];
      rootScope.addEventListener('ugram_history_updated', (ev) => events.push(ev));

      const deletedInMemory = [];
      const historySet = new Set([10, 20, 30]);
      const manager = new AppUgramManager();
      manager.accountNumber = 1;
      manager.rootScope = rootScope;
      manager.vault = new LocalVault(1, 'records', vaultStorage);
      manager.setSettings(copy(SETTINGS_INIT.ugram));
      manager.appMessagesManager = {
        getHistoryMessagesStorage: () => ({type: 'history'}),
        deleteMessageFromStorage: (_storage, mid) => deletedInMemory.push(mid),
        getHistoryStorage: () => ({history: historySet})
      };

      // Toggle keepFullChatHistory
      expect(await manager.isKeepFullChatHistory(-42)).toBe(false);
      expect(await manager.setKeepFullChatHistory(-42, true)).toBe(true);
      expect(await manager.isKeepFullChatHistory(-42)).toBe(true);
      expect(await manager.getKeepFullHistoryPeers()).toEqual(['-42']);
      expect(isProtectedHistoryPeer(-42, 1)).toBe(true);

      // Simulate restart with a fresh AppUgramManager loading from the same vault
      await setProtectedHistoryPeers({accountNumber: 1, peerIds: []});
      expect(isProtectedHistoryPeer(-42, 1)).toBe(false);
      const reloaded = new AppUgramManager();
      reloaded.accountNumber = 1;
      reloaded.rootScope = rootScope;
      reloaded.vault = new LocalVault(1, 'records', vaultStorage);
      reloaded.setSettings(copy(SETTINGS_INIT.ugram));
      await reloaded.ensureKeepFullHistoryLoaded();
      expect(await reloaded.isKeepFullChatHistory(-42)).toBe(true);
      expect(isProtectedHistoryPeer(-42, 1)).toBe(true);

      // Populate LocalCacheDb + vault edits (2 edits on mid 10, 1 edit on mid 20) + deletions (mid 20, mid 30)
      await persistMessagesSnapshot({
        accountNumber: 1,
        peerId: -42,
        messages: [makeMessage(-42, 10), makeMessage(-42, 20), makeMessage(-42, 30), makeMessage(-42, 40)],
        immediate: true
      });
      await manager.recordMessageEdit(-42, 10, makeMessage(-42, 10, 100, 'v1'), makeMessage(-42, 10, 100, 'v2'));
      await manager.recordMessageEdit(-42, 10, makeMessage(-42, 10, 100, 'v2'), makeMessage(-42, 10, 100, 'v3'));
      await manager.recordMessageEdit(-42, 20, makeMessage(-42, 20, 200, 'a'), makeMessage(-42, 20, 200, 'b'));
      await manager.recordMessageDeletions(-42, [
        {mid: 20, message: makeMessage(-42, 20, 200, 'b')},
        {mid: 30, message: makeMessage(-42, 30, 300, 'c')}
      ]);

      // Stats count distinct edited (2: mids 10 & 20) and deleted (2: mids 20 & 30) messages
      expect(await manager.getPeerHistoryStats(-42)).toEqual({
        savedMessages: 4,
        deletedMessages: 2,
        editedMessages: 2,
        keepFullHistory: true
      });

      // clearMessageDeletions for mid 20 purges vault, memory, AND LocalCacheDb
      const clearedDel = await manager.clearMessageDeletions(-42, [20]);
      expect(clearedDel).toBe(1);
      expect(deletedInMemory).toContain(20);
      expect(historySet.has(20)).toBe(false);
      expect(await countCachedPeerMessages({accountNumber: 1, peerId: -42})).toBe(3); // mid 20 purged from LocalCacheDb!

      // clearMessageEdits selectively removes only mid 10 (2 edit records)
      const clearedEdits = await manager.clearMessageEdits(-42, [10]);
      expect(clearedEdits).toBe(2);
      expect(await manager.getPeerHistoryStats(-42)).toEqual({
        savedMessages: 3,
        deletedMessages: 1,
        editedMessages: 1,
        keepFullHistory: true
      });

      // clearAllPeerSavedHistory removes all remaining deletions, edits, and cached messages
      const clearedAll = await manager.clearAllPeerSavedHistory(-42);
      expect(clearedAll).toEqual({
        deletedMessages: 1,
        editedMessages: 1,
        savedMessages: 2 // mid 30 purged by clearMessageDeletions, remaining mids 10 & 40 by clearPeerCachedMessages
      });
      expect(await manager.getPeerHistoryStats(-42)).toEqual({
        savedMessages: 0,
        deletedMessages: 0,
        editedMessages: 0,
        keepFullHistory: true
      });
      expect(events.some((ev) => ev?.peerId === -42)).toBe(true);
    });
  });

  describe('createChatHistoryDownloader', () => {
    it('paginates backward until isEnd, persists all pages with Infinity cap, and marks peer as protected', async() => {
      const driver = createMemoryDriver();
      const db = new LocalCacheDb({accountNumber: 1, driver});
      await db.ensureSchemaVersion();

      const page1 = [];
      const page2 = [];
      const page3 = [];
      for(let i = 600; i >= 401; --i) page1.push(makeMessage(-777, i, 1000 + i));
      for(let i = 400; i >= 201; --i) page2.push(makeMessage(-777, i, 1000 + i));
      for(let i = 200; i >= 1; --i) page3.push(makeMessage(-777, i, 1000 + i));

      const byMid = new Map([...page1, ...page2, ...page3].map((m) => [m.mid, m]));
      const getHistory = vi.fn(async({offsetId}) => {
        if(offsetId === 0) {
          return {count: 600, messages: page1, isEnd: {top: false, bottom: true}};
        }
        if(offsetId === 401) {
          // Exercise history + getMessageByPeer resolution path
          return {count: 600, history: page2.map((m) => m.mid), isEnd: {top: false, bottom: false}};
        }
        if(offsetId === 201) {
          return {count: 600, messages: page3, isEnd: {top: true, bottom: false}};
        }
        return {count: 600, messages: [], isEnd: true};
      });
      const getMessageByPeer = vi.fn((_peerId, mid) => byMid.get(mid));
      const setKeepFullChatHistory = vi.fn(async() => true);

      const downloader = createChatHistoryDownloader({pageSpacingMs: 0});
      const peerEvents = [];
      const allEvents = [];
      const unsubPeer = downloader.subscribe(-777, (s) => peerEvents.push(s));
      const unsubAll = downloader.subscribeAll((s) => allEvents.push(s));

      const finalStatus = await downloader.start(-777, {
        managers: ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, history: {...__m.appUgramManager}}); return __m; })({
          appMessagesManager: {getHistory, getMessageByPeer},
          appUgramManager: {setKeepFullChatHistory}
        }),
        accountNumber: 1,
        pageSize: 200,
        pageSpacingMs: 0,
        db
      });

      expect(setKeepFullChatHistory).toHaveBeenCalledWith(-777, true);
      expect(getHistory).toHaveBeenCalledTimes(3);
      expect(getHistory).toHaveBeenNthCalledWith(1, {peerId: -777, offsetId: 0, limit: 200});
      expect(getHistory).toHaveBeenNthCalledWith(2, {peerId: -777, offsetId: 401, limit: 200});
      expect(getHistory).toHaveBeenNthCalledWith(3, {peerId: -777, offsetId: 201, limit: 200});

      expect(finalStatus.completed).toBe(true);
      expect(finalStatus.running).toBe(false);
      expect(finalStatus.cancelled).toBe(false);
      expect(finalStatus.pagesFetched).toBe(3);
      expect(finalStatus.savedCount).toBe(600);
      expect(finalStatus.totalCount).toBe(600);
      expect(finalStatus.error).toBeNull();
      expect(downloader.isRunning(-777)).toBe(false);

      // All 600 messages persisted (> 500 default cap!)
      expect(await db.countPeerMessages(-777)).toBe(600);
      expect(peerEvents.some((s) => s.pagesFetched === 2 && s.savedCount === 400)).toBe(true);
      expect(allEvents.some((s) => s.completed === true && s.savedCount === 600)).toBe(true);

      unsubPeer();
      unsubAll();
    });

    it('stops cleanly mid-download while preserving already-saved pages and prevents duplicate starts', async() => {
      vi.useFakeTimers();
      const driver = createMemoryDriver();
      const db = new LocalCacheDb({accountNumber: 1, driver});
      await db.ensureSchemaVersion();

      const getHistory = vi.fn(async({offsetId}) => {
        if(offsetId === 0) {
          return {
            count: 50,
            messages: [makeMessage(321, 50), makeMessage(321, 49), makeMessage(321, 48)],
            isEnd: {top: false, bottom: true}
          };
        }
        return {
          count: 50,
          messages: [makeMessage(321, 47), makeMessage(321, 46)],
          isEnd: {top: true, bottom: false}
        };
      });

      const downloader = createChatHistoryDownloader();
      const managers = ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({appMessagesManager: {getHistory}});

      const p1 = downloader.start(321, {managers, pageSize: 3, pageSpacingMs: 500, db});
      // Duplicate start while running returns exact same promise and does not spawn a second fetch
      const p2 = downloader.start(321, {managers, pageSize: 3, pageSpacingMs: 500, db});
      expect(p2).toBe(p1);
      expect(downloader.isRunning(321)).toBe(true);

      // Let page 1 fetch and persist, then pause inside the 500ms pageSpacingMs sleep
      await vi.advanceTimersByTimeAsync(50);
      expect(getHistory).toHaveBeenCalledTimes(1);
      expect(await db.countPeerMessages(321)).toBe(3);

      // Stop mid-download
      expect(downloader.stop(321)).toBe(true);
      const status = await p1;
      expect(status.running).toBe(false);
      expect(status.cancelled).toBe(true);
      expect(status.completed).toBe(false);
      expect(status.pagesFetched).toBe(1);
      expect(status.savedCount).toBe(3);
      expect(getHistory).toHaveBeenCalledTimes(1);
      // Already saved page remains intact in LocalCacheDb
      expect(await db.countPeerMessages(321)).toBe(3);
    });

    it('retries FLOOD_WAIT errors with floodWaitUntil tracking and completes', async() => {
      vi.useFakeTimers();
      const driver = createMemoryDriver();
      const db = new LocalCacheDb({accountNumber: 1, driver});
      await db.ensureSchemaVersion();

      let attempt = 0;
      const getHistory = vi.fn(async() => {
        attempt += 1;
        if(attempt === 1) {
          throw {type: 'FLOOD_WAIT_2'};
        }
        return {
          count: 2,
          messages: [makeMessage(888, 2), makeMessage(888, 1)],
          isEnd: true
        };
      });

      const downloader = createChatHistoryDownloader();
      const snapshots = [];
      downloader.subscribe(888, (s) => snapshots.push(s));

      const promise = downloader.start(888, {
        managers: ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({appMessagesManager: {getHistory}}),
        pageSpacingMs: 0,
        db
      });

      await vi.advanceTimersByTimeAsync(100);
      expect(getHistory).toHaveBeenCalledTimes(1);
      expect(downloader.getStatus(888).floodWaitUntil).toBeGreaterThan(0);

      await vi.advanceTimersByTimeAsync(2100);
      const finalStatus = await promise;
      expect(getHistory).toHaveBeenCalledTimes(2);
      expect(finalStatus.completed).toBe(true);
      expect(finalStatus.floodWaitUntil).toBe(0);
      expect(finalStatus.savedCount).toBe(2);
      expect(snapshots.some((s) => s.floodWaitUntil > 0)).toBe(true);
      expect(await db.countPeerMessages(888)).toBe(2);
    });
  });
});
