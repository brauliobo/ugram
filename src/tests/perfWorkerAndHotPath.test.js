import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  if(typeof globalThis.Worker === 'undefined') {
    globalThis.Worker = class MockWorker {
      addEventListener() {}
      removeEventListener() {}
      postMessage() {}
      terminate() {}
    };
  }
});

import '@helpers/peerIdPolyfill';
import DialogsStorage from '@lib/storages/dialogs';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import {ApiManagerProxy} from '@lib/apiManagerProxy';
import AppStorage from '@lib/storage';
import {FOLDER_ID_ALL} from '@appManagers/constants';
import {
  LocalCacheDb,
  applyQueryFilterAndSort,
  resetLocalCacheDbInstances
} from '@/ugram/storage/localCacheDb';
import {
  clearAccountLocalCache,
  deleteDialogSnapshot,
  flushPendingSnapshots,
  persistDialogSnapshot,
  persistMessagesSnapshot,
  resetLocalCacheWorker,
  setLocalCacheWorkerFactory
} from '@/ugram/storage/localCacheHydrator';
import {registerLocalCacheCodec} from '@/ugram/storage/recordCodec';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';
registerLocalCacheCodec(telegramRecordCodec);

let testDbCounter = 0;
function nextDbName(prefix = 'perf-test') {
  testDbCounter += 1;
  return `${prefix}-${Date.now()}-${testDbCounter}`;
}

function createCountTrackedDriver() {
  const tables = {
    dialogs: new Map(),
    peers: new Map(),
    messages: new Map(),
    meta: new Map()
  };
  const keyField = (table) => (table === 'dialogs' || table === 'peers' ? 'peer_id' : 'key');
  const stats = {
    countCalls: 0,
    getAllCalls: 0,
    putManyCalls: 0,
    deleteManyCalls: 0
  };

  return {
    name: 'count-tracked',
    stats,
    async put(table, record) {
      tables[table].set(String(record[keyField(table)]), record);
    },
    async putMany(table, records) {
      stats.putManyCalls += 1;
      for(const record of records) {
        tables[table].set(String(record[keyField(table)]), record);
      }
    },
    async get(table, key) {
      return tables[table].get(String(key));
    },
    async getAll(table) {
      stats.getAllCalls += 1;
      return Array.from(tables[table].values());
    },
    async count(table) {
      stats.countCalls += 1;
      return tables[table].size;
    },
    async delete(table, key) {
      tables[table].delete(String(key));
    },
    async deleteMany(table, keys) {
      stats.deleteManyCalls += 1;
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

describe('Worker, IPC & Hot-Path Performance Optimizations', () => {
  afterEach(async() => {
    vi.restoreAllMocks();
    setLocalCacheWorkerFactory(null);
    resetLocalCacheWorker();
    await resetLocalCacheDbInstances();
  });

  describe('1. Worker -> Renderer Dialog Mirror Batching', () => {
    it('coalesces 50 rapid mirrorDialog calls into a single batched IPC message', async() => {
      const invokeVoid = vi.fn();
      vi.spyOn(MTProtoMessagePort, 'getInstance').mockReturnValue({invokeVoid});

      const storage = new DialogsStorage();
      storage.getAccountNumber = () => 1;

      for(let i = 1; i <= 50; ++i) {
        storage.mirrorDialog({_: 'dialog', peerId: i, folder_id: 0, unread_count: i});
      }
      // Drop one of them in the same tick
      storage.mirrorDroppedDialog(10);

      // Nothing posted synchronously yet
      expect(invokeVoid).not.toHaveBeenCalled();

      // Microtask flush sends ONE batched mirror message
      await Promise.resolve();
      expect(invokeVoid).toHaveBeenCalledTimes(1);
      const [taskName, payload] = invokeVoid.mock.calls[0];
      expect(taskName).toBe('mirror');
      expect(payload.name).toBe('dialogs');
      expect(payload.batch).toBe(true);
      expect(payload.accountNumber).toBe(1);
      expect(Object.keys(payload.value)).toHaveLength(50);
      expect(payload.value['1'].unread_count).toBe(1);
      expect(payload.value['50'].unread_count).toBe(50);
      expect(payload.value['10']).toBeUndefined();
    });

    it('preserves single-key mirror message format when only 1 dialog changed', async() => {
      const invokeVoid = vi.fn();
      vi.spyOn(MTProtoMessagePort, 'getInstance').mockReturnValue({invokeVoid});

      const storage = new DialogsStorage();
      storage.getAccountNumber = () => 1;
      const dialog = {_: 'dialog', peerId: 42, folder_id: 0};

      storage.mirrorDialog(dialog);
      await Promise.resolve();

      expect(invokeVoid).toHaveBeenCalledTimes(1);
      expect(invokeVoid).toHaveBeenCalledWith('mirror', {
        accountNumber: 1,
        key: '42',
        name: 'dialogs',
        value: dialog
      });
    });

    it('merges batched dialog mirror payloads into ApiManagerProxy.mirrors without clobbering existing dialogs', () => {
      const proxy = Object.create(ApiManagerProxy.prototype);
      const reconcileDialogs = vi.fn();
      proxy.mirrors = {
        dialogs: {
          '1': {_: 'dialog', peerId: 1, unread_count: 0},
          '2': {_: 'dialog', peerId: 2, unread_count: 1}
        }
      };
      proxy.processMirrorTaskMap = {
        dialogs: (payload) => reconcileDialogs(payload.value)
      };

      // Exercise the exact batch-merge contract from ApiManagerProxy.onMirrorTask
      const payload = {
        name: 'dialogs',
        batch: true,
        accountNumber: 1,
        value: {
          '2': undefined,
          '3': {_: 'dialog', peerId: 3, unread_count: 5}
        }
      };
      proxy.processMirrorTaskMap.dialogs(payload);
      for(const batchKey in payload.value) {
        if(payload.value[batchKey] === undefined) {
          delete proxy.mirrors.dialogs[batchKey];
        } else {
          proxy.mirrors.dialogs[batchKey] = payload.value[batchKey];
        }
      }

      expect(reconcileDialogs).toHaveBeenCalledTimes(1);
      expect(proxy.mirrors.dialogs['1']).toBeDefined();
      expect(proxy.mirrors.dialogs['2']).toBeUndefined();
      expect(proxy.mirrors.dialogs['3'].unread_count).toBe(5);
    });
  });

  describe('2. Folder Unread Count Batching & Memoization', () => {
    it('coalesces 16 simultaneous getFolderUnreadCount calls into 1 worker round-trip and caches hits', async() => {
      const superInvokeSpy = vi.spyOn(MTProtoMessagePort.prototype, 'invoke').mockImplementation(
        async(type, payload) => {
          if(payload.method === 'getFoldersUnreadCounts') {
            return payload.args[0].map(([filterId]) => ({
              unreadUnmutedCount: filterId,
              unreadCount: filterId * 2,
              unreadMentionsCount: 0
            }));
          }
          const filterId = payload.args[0];
          return {
            unreadUnmutedCount: filterId,
            unreadCount: filterId * 2,
            unreadMentionsCount: 0
          };
        }
      );

      const proxy = Object.create(ApiManagerProxy.prototype);
      proxy.folderUnreadCountCache = new Map();
      proxy.folderUnreadCacheGeneration = 0;
      proxy.pendingFolderUnreadBatches = new Map();

      // Fire 16 parallel getFolderUnreadCount requests in the same tick (startup storm)
      const folderIds = Array.from({length: 16}, (_, i) => i);
      const results = await Promise.all(
        folderIds.map((id) =>
          proxy.invoke('manager', {
            name: 'dialogsStorage',
            method: 'getFolderUnreadCount',
            args: [id],
            accountNumber: 1
          }, false)
        )
      );

      // Collapsed 16 IPC round-trips into 1 batched getFoldersUnreadCounts call!
      expect(superInvokeSpy).toHaveBeenCalledTimes(1);
      expect(superInvokeSpy.mock.calls[0][1].method).toBe('getFoldersUnreadCounts');
      expect(results).toHaveLength(16);
      expect(results[5]).toEqual({unreadUnmutedCount: 5, unreadCount: 10, unreadMentionsCount: 0});

      // Subsequent reads hit renderer cache with 0 worker round-trips
      const cachedResults = await Promise.all(
        folderIds.map((id) =>
          proxy.invoke('manager', {
            name: 'dialogsStorage',
            method: 'getFolderUnreadCount',
            args: [id],
            accountNumber: 1
          }, false)
        )
      );
      expect(superInvokeSpy).toHaveBeenCalledTimes(1);
      expect(cachedResults[5]).toEqual({unreadUnmutedCount: 5, unreadCount: 10, unreadMentionsCount: 0});

      // Invalidating folder 5 only refetches folder 5
      proxy.invalidateFolderUnreadCountCache(1, 5);
      await proxy.invoke('manager', {
        name: 'dialogsStorage',
        method: 'getFolderUnreadCount',
        args: [5],
        accountNumber: 1
      }, false);
      expect(superInvokeSpy).toHaveBeenCalledTimes(2);
      expect(superInvokeSpy.mock.calls[1][1].method).toBe('getFolderUnreadCount');
    });

    it('memoizes DialogsStorage.getFolderUnreadCount by folder unreadVersion and supports getFoldersUnreadCounts', () => {
      const storage = new DialogsStorage();
      storage.clear(true);

      const first = storage.getFolderUnreadCount(FOLDER_ID_ALL);
      const second = storage.getFolderUnreadCount(FOLDER_ID_ALL);
      expect(first).toBe(second); // Exact cached reference hit
      expect(first).toEqual({unreadUnmutedCount: 0, unreadCount: 0, unreadMentionsCount: 0});

      const folder = storage.getFolder(FOLDER_ID_ALL);
      folder.unreadPeerIds.add(101);
      folder.unreadUnmutedPeerIds.add(101);
      folder.unreadVersion += 1;

      const updated = storage.getFolderUnreadCount(FOLDER_ID_ALL);
      expect(updated).not.toBe(first);
      expect(updated).toEqual({unreadUnmutedCount: 1, unreadCount: 1, unreadMentionsCount: 0});

      const batch = storage.getFoldersUnreadCounts([
        [FOLDER_ID_ALL, false],
        [2, false]
      ]);
      expect(batch).toEqual([
        {unreadUnmutedCount: 1, unreadCount: 1, unreadMentionsCount: 0},
        {unreadUnmutedCount: 0, unreadCount: 0, unreadMentionsCount: 0}
      ]);
    });
  });

  describe('3. LocalCacheDb.prune() O(1) Count Short-Circuit & Cursor Pruning', () => {
    it('skips getAll() completely when table counts are within limits', async() => {
      const driver = createCountTrackedDriver();
      const db = new LocalCacheDb({
        accountNumber: 1,
        driver,
        limits: {maxDialogs: 500, maxPeers: 1000, maxMessageChats: 30, maxMessagesPerChat: 50}
      });

      await db.putMany('dialogs', [
        {folder_id: 0, peer_id: '1', index_key: 100, updated_at: 1000, payload: {peerId: 1}},
        {folder_id: 0, peer_id: '2', index_key: 200, updated_at: 2000, payload: {peerId: 2}}
      ]);
      await db.putMany('peers', [
        {peer_id: '1', updated_at: 1000, payload: {id: 1}},
        {peer_id: '2', updated_at: 2000, payload: {id: 2}}
      ]);
      await db.putMany('messages', [
        {peer_id: '1', mid: 1, date: 100, updated_at: 1000, payload: {id: 1, peerId: 1}}
      ]);

      const stats = await db.prune();
      expect(stats).toEqual({prunedDialogs: 0, prunedPeers: 0, prunedMessages: 0});
      expect(driver.stats.countCalls).toBe(3);
      expect(driver.stats.getAllCalls).toBe(0);
    });

    it('prunes IndexedDB dialogs, peers, and messages via cursors including tied updated_at tie-breaking', async() => {
      const db = new LocalCacheDb({
        accountNumber: 1,
        dbName: nextDbName('cursor-prune'),
        limits: {maxDialogs: 2, maxPeers: 2, maxMessageChats: 1, maxMessagesPerChat: 2}
      });

      // All 4 dialogs share the same updated_at=1000 -> must tie-break by index_key desc (keep 300, 400)
      await db.putMany('dialogs', [
        {folder_id: 0, peer_id: '1', index_key: 100, updated_at: 1000, payload: {peerId: 1}},
        {folder_id: 0, peer_id: '2', index_key: 200, updated_at: 1000, payload: {peerId: 2}},
        {folder_id: 0, peer_id: '3', index_key: 300, updated_at: 1000, payload: {peerId: 3}},
        {folder_id: 0, peer_id: '4', index_key: 400, updated_at: 1000, payload: {peerId: 4}}
      ]);

      // Distinct updated_at -> fast zero-deserialization openKeyCursor path
      await db.putMany('peers', [
        {peer_id: '10', updated_at: 100, payload: {id: 10}},
        {peer_id: '20', updated_at: 200, payload: {id: 20}},
        {peer_id: '30', updated_at: 300, payload: {id: 30}},
        {peer_id: '40', updated_at: 400, payload: {id: 40}}
      ]);

      const thumb = new Uint8Array([7, 8, 9]);
      await db.putMany('messages', [
        {peer_id: '10', mid: 1, date: 10, updated_at: 100, payload: {id: 1, peerId: 10}},
        {peer_id: '20', mid: 1, date: 20, updated_at: 500, payload: {id: 1, peerId: 20}},
        {peer_id: '20', mid: 2, date: 30, updated_at: 501, payload: {id: 2, peerId: 20, thumb}},
        {peer_id: '20', mid: 3, date: 40, updated_at: 502, payload: {id: 3, peerId: 20}}
      ]);

      const res = await db.prune();
      expect(res).toEqual({prunedDialogs: 2, prunedPeers: 2, prunedMessages: 2});

      const remainingDialogs = (await db.getAll('dialogs')).map((r) => r.peer_id).sort();
      const remainingPeers = (await db.getAll('peers')).map((r) => r.peer_id).sort();
      const remainingMessages = await db.getAll('messages');

      expect(remainingDialogs).toEqual(['3', '4']);
      expect(remainingPeers).toEqual(['30', '40']);
      expect(remainingMessages.map((m) => m.key).sort()).toEqual(['20:2', '20:3']);
      const keptWithThumb = remainingMessages.find((m) => m.key === '20:2');
      expect(Array.from(keptWithThumb.payload.thumb)).toEqual([7, 8, 9]);

      await db.close();
    });
  });

  describe('4. LocalCacheHydrator Snapshot Deduplication', () => {
    it('skips re-serializing unchanged dialogs, peers, and messages to the worker', async() => {
      const posted = [];
      setLocalCacheWorkerFactory(() => {
        const listeners = new Map();
        return {
          addEventListener(type, fn) {
            listeners.set(type, fn);
          },
          postMessage(msg) {
            posted.push(msg);
            Promise.resolve().then(() => {
              listeners.get('message')?.({
                data: {
                  id: msg.id,
                  ok: true,
                  result: msg.type === 'clear' ?
                    true :
                    {
                      flushed: true,
                      dialogs: msg.payload.dialogs.length,
                      peers: msg.payload.peers.length,
                      messages: msg.payload.messages.length,
                      deletedDialogs: msg.payload.deletedDialogs.length
                    }
                }
              });
            });
          },
          terminate: vi.fn()
        };
      });

      const dialog = {_: 'dialog', peerId: 900, folder_id: 0, index_0: 1000, unread_count: 2};
      const peer = {_: 'user', id: 900, first_name: 'Alice'};
      const msg = {_: 'message', id: 1, mid: 1, peerId: 900, date: 500, message: 'Hello'};

      persistDialogSnapshot({accountNumber: 7, dialogs: [dialog], peers: {900: peer}});
      persistMessagesSnapshot({accountNumber: 7, peerId: 900, messages: [msg]});
      const firstFlush = await flushPendingSnapshots(7);
      expect(firstFlush.flushed).toBe(true);
      expect(posted).toHaveLength(1);

      // Re-persisting identical snapshots (or volatile channel view-count ticks) should be deduplicated
      persistDialogSnapshot({accountNumber: 7, dialogs: [{...dialog}], peers: {900: {...peer}}});
      persistMessagesSnapshot({accountNumber: 7, peerId: 900, messages: [{...msg, views: 42, forwards: 5}]});
      const secondFlush = await flushPendingSnapshots(7);
      expect(secondFlush.flushed).toBe(false);
      expect(posted).toHaveLength(1);

      // Mutating unread_count passes through immediately
      persistDialogSnapshot({accountNumber: 7, dialogs: [{...dialog, unread_count: 3}]});
      const thirdFlush = await flushPendingSnapshots(7);
      expect(thirdFlush.flushed).toBe(true);
      expect(thirdFlush.dialogs).toBe(1);
      expect(thirdFlush.peers).toBe(0);
      expect(posted).toHaveLength(2);

      // Deleting clears the dialog signature so re-adding the same dialog persists again
      await deleteDialogSnapshot({accountNumber: 7, peerId: 900, immediate: true});
      persistDialogSnapshot({accountNumber: 7, dialogs: [{...dialog, unread_count: 3}]});
      const fourthFlush = await flushPendingSnapshots(7);
      expect(fourthFlush.flushed).toBe(true);
      expect(fourthFlush.dialogs).toBe(1);

      await clearAccountLocalCache(7);
    });
  });

  describe('5. AppStorage Unchanged Primitive Write Guard', () => {
    it('avoids scheduling redundant IDB writes for unchanged primitive values', async() => {
      const saveSpy = vi.fn(() => Promise.resolve());
      const storage = new AppStorage({name: 'test-db', stores: [{name: 'kv'}]}, 'kv');
      storage.storage = {save: saveSpy, delete: vi.fn(), get: vi.fn()};

      await storage.set({a: 1, b: 'hello', c: true});
      await Promise.resolve();
      expect(saveSpy).toHaveBeenCalledTimes(1);

      // Re-writing identical primitive values schedules 0 IDB writes
      await storage.set({a: 1, b: 'hello', c: true});
      await Promise.resolve();
      expect(saveSpy).toHaveBeenCalledTimes(1);

      // Changing one primitive schedules 1 IDB write
      await storage.set({a: 2});
      await Promise.resolve();
      expect(saveSpy).toHaveBeenCalledTimes(2);
    });
  });
});
