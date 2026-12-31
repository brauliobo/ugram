import {afterEach, describe, expect, it, vi} from 'vitest';
import {createPeersStore} from '@stores/peers';
import {createDialogsStore} from '@stores/dialogs';
import {
  DEFAULT_LOCAL_CACHE_LIMITS,
  LocalCacheDb,
  applyQueryFilterAndSort,
  clearAccountLocalCache,
  deleteDialogSnapshot,
  flushPendingSnapshots,
  getDefaultLocalCacheDriver,
  getRegisteredLocalCacheDrivers,
  hydrateColdStart,
  persistDialogSnapshot,
  persistMessagesSnapshot,
  readCachedMessages,
  registerLocalCacheDriver,
  resetLocalCacheDbInstances,
  setDefaultLocalCacheDriver,
  unregisterLocalCacheDriver
} from '@/ugram/storage';
import {
  persistForumTopics,
  persistFullPeer,
  readForumTopics,
  readFullPeer
} from '@/ugram/storage/localCacheHydrator';
import {extractSearchTokens} from '@/ugram/storage/localSearch';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';

let testDbCounter = 0;

function nextDbName(prefix = 'test-local-cache') {
  testDbCounter += 1;
  return `${prefix}-${Date.now()}-${testDbCounter}`;
}

function createMemoryDriver(name = 'sqlite') {
  const tables = {
    dialogs: new Map(),
    peers: new Map(),
    messages: new Map(),
    meta: new Map()
  };
  const keyField = (table) => (table === 'dialogs' || table === 'peers' ? 'peer_id' : 'key');
  const calls = [];

  return {
    name,
    calls,
    async put(table, record) {
      calls.push({op: 'put', table, record});
      tables[table].set(String(record[keyField(table)]), record);
    },
    async putMany(table, records) {
      calls.push({op: 'putMany', table, count: records.length});
      for(const record of records) {
        tables[table].set(String(record[keyField(table)]), record);
      }
    },
    async get(table, key) {
      calls.push({op: 'get', table, key});
      return tables[table].get(String(key));
    },
    async getAll(table) {
      calls.push({op: 'getAll', table});
      return Array.from(tables[table].values());
    },
    async delete(table, key) {
      calls.push({op: 'delete', table, key});
      tables[table].delete(String(key));
    },
    async clear(table) {
      calls.push({op: 'clear', table});
      if(table) {
        tables[table].clear();
      } else {
        Object.values(tables).forEach((map) => map.clear());
      }
    },
    async query(table, options) {
      calls.push({op: 'query', table, options});
      return applyQueryFilterAndSort(Array.from(tables[table].values()), options);
    },
    async close() {
      calls.push({op: 'close'});
    }
  };
}

describe('LocalCacheDb & LocalCacheHydrator', () => {
  afterEach(async() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    setDefaultLocalCacheDriver('idb');
    unregisterLocalCacheDriver('sqlite');
    unregisterLocalCacheDriver('pglite');
    await resetLocalCacheDbInstances();
  });

  it('round-trips dialogs, peers, messages, and meta through IndexedDB preserving Uint8Array binary fields', async() => {
    const dbName = nextDbName('idb-roundtrip');
    const db = new LocalCacheDb({accountNumber: 1, dbName, codec: telegramRecordCodec});

    const strippedThumb = new Uint8Array([1, 2, 3, 255, 0, 42, 128]);
    const fileReference = new Uint8Array([10, 20, 30, 40, 50]);

    await db.ensureSchemaVersion();
    await db.put('peers', {
      peer_id: '101',
      updated_at: 1000,
      payload: {
        _: 'user',
        id: 101,
        first_name: 'Alice',
        photo: {
          _: 'userProfilePhoto',
          stripped_thumb: strippedThumb
        }
      }
    });
    await db.put('dialogs', {
      folder_id: 0,
      peer_id: '101',
      index_key: 5000,
      updated_at: 2000,
      payload: {
        _: 'dialog',
        peerId: 101,
        folder_id: 0,
        index_0: 5000,
        unread_count: 3
      }
    });
    await db.putMany('messages', [
      {
        peer_id: '101',
        mid: 11,
        date: 1700000011,
        updated_at: 2001,
        payload: {
          _: 'message',
          id: 11,
          mid: 11,
          peerId: 101,
          date: 1700000011,
          message: 'Hello binary',
          media: {
            _: 'messageMediaDocument',
            document: {
              _: 'document',
              file_reference: fileReference
            }
          }
        }
      },
      {
        peer_id: '101',
        mid: 12,
        date: 1700000012,
        updated_at: 2002,
        payload: {
          _: 'message',
          id: 12,
          mid: 12,
          peerId: 101,
          date: 1700000012,
          message: 'Second message'
        }
      }
    ]);
    await db.close();

    // Re-open fresh instance against the same IndexedDB database (simulates app restart)
    const reopened = new LocalCacheDb({accountNumber: 1, dbName, codec: telegramRecordCodec});
    const peerRow = await reopened.get('peers', '101');
    const dialogRow = await reopened.get('dialogs', '101');
    const msgRows = await reopened.query('messages', {
      where: {peer_id: '101'},
      orderBy: ['date', 'mid'],
      direction: 'desc'
    });

    expect(peerRow.payload.first_name).toBe('Alice');
    expect(ArrayBuffer.isView(peerRow.payload.photo.stripped_thumb)).toBe(true);
    expect(Object.prototype.toString.call(peerRow.payload.photo.stripped_thumb)).toBe('[object Uint8Array]');
    expect(Array.from(peerRow.payload.photo.stripped_thumb)).toEqual(Array.from(strippedThumb));

    expect(dialogRow.folder_id).toBe(0);
    expect(dialogRow.index_key).toBe(5000);
    expect(dialogRow.payload.unread_count).toBe(3);

    expect(msgRows).toHaveLength(2);
    expect(msgRows[0].mid).toBe(12);
    expect(msgRows[1].mid).toBe(11);
    expect(ArrayBuffer.isView(msgRows[1].payload.media.document.file_reference)).toBe(true);
    expect(Object.prototype.toString.call(msgRows[1].payload.media.document.file_reference)).toBe('[object Uint8Array]');
    expect(Array.from(msgRows[1].payload.media.document.file_reference)).toEqual(Array.from(fileReference));

    // Delete & clear
    await reopened.delete('messages', '101:12');
    expect(await reopened.get('messages', '101:12')).toBeUndefined();
    await reopened.clear('dialogs');
    expect(await reopened.getAll('dialogs')).toEqual([]);

    await reopened.close();
  });

  it('enforces bounded LRU pruning across dialogs, peers, and messages', async() => {
    const db = new LocalCacheDb({
      accountNumber: 1,
      dbName: nextDbName('idb-prune'),
      codec: telegramRecordCodec,
      limits: {
        maxDialogs: 3,
        maxPeers: 4,
        maxMessageChats: 2,
        maxMessagesPerChat: 2
      }
    });

    await db.putMany('dialogs', [1, 2, 3, 4, 5].map((id) => ({
      folder_id: 0,
      peer_id: String(id),
      index_key: id * 100,
      updated_at: id * 1000,
      payload: {_: 'dialog', peerId: id, index_0: id * 100}
    })));

    await db.putMany('peers', [1, 2, 3, 4, 5, 6].map((id) => ({
      peer_id: String(id),
      updated_at: id * 1000,
      payload: {_: 'user', id, first_name: `User ${id}`}
    })));

    // 3 chats, 3 messages each -> should keep top 2 chats (chat 2 & chat 3) with 2 newest messages each
    const messageRecords = [];
    for(const chatId of [1, 2, 3]) {
      for(const mid of [1, 2, 3]) {
        messageRecords.push({
          peer_id: String(chatId),
          mid,
          date: chatId * 1000 + mid * 10,
          updated_at: chatId * 10000 + mid * 100,
          payload: {_: 'message', id: mid, mid, peerId: chatId, date: chatId * 1000 + mid * 10}
        });
      }
    }
    await db.putMany('messages', messageRecords);

    const stats = await db.prune();
    expect(stats).toEqual({
      prunedDialogs: 2,
      prunedPeers: 2,
      prunedMessages: 5
    });

    const remainingDialogs = (await db.getAll('dialogs')).map((r) => r.peer_id).sort();
    const remainingPeers = (await db.getAll('peers')).map((r) => r.peer_id).sort();
    const remainingMessages = await db.getAll('messages');

    expect(remainingDialogs).toEqual(['3', '4', '5']);
    expect(remainingPeers).toEqual(['3', '4', '5', '6']);
    expect(remainingMessages).toHaveLength(4);
    expect(remainingMessages.map((m) => m.key).sort()).toEqual(['2:2', '2:3', '3:2', '3:3']);

    // Verify default limits match v2 offline-capable specification
    expect(DEFAULT_LOCAL_CACHE_LIMITS).toMatchObject({
      maxDialogs: 1000,
      maxPeers: 3000,
      maxMessagesPerChat: 500,
      maxMessageChats: 200,
      maxTotalMessages: 50000
    });

    await db.close();
  });

  it('supports pluggable driver registration (sqlite / pglite) behind the same schema and API', async() => {
    const sqliteDriver = createMemoryDriver('sqlite');
    const pgliteDriver = createMemoryDriver('pglite');

    registerLocalCacheDriver('sqlite', () => sqliteDriver);
    registerLocalCacheDriver('pglite', () => pgliteDriver);

    expect(getRegisteredLocalCacheDrivers()).toEqual(expect.arrayContaining(['idb', 'sqlite', 'pglite']));
    expect(getDefaultLocalCacheDriver()).toBe('idb');

    const db = new LocalCacheDb({accountNumber: 2, driverName: 'sqlite', codec: telegramRecordCodec});
    await db.ensureSchemaVersion();
    await db.put('dialogs', {
      folder_id: 1,
      peer_id: '-100555',
      index_key: 999,
      updated_at: 4242,
      payload: {_: 'dialog', peerId: -100555, folder_id: 1, index_1: 999}
    });

    const queried = await db.query('dialogs', {where: {folder_id: 1}});
    expect(queried).toHaveLength(1);
    expect(queried[0].peer_id).toBe('-100555');
    expect(sqliteDriver.calls.some((c) => c.op === 'put' && c.table === 'dialogs')).toBe(true);
    expect(sqliteDriver.calls.some((c) => c.op === 'query' && c.table === 'dialogs')).toBe(true);

    setDefaultLocalCacheDriver('pglite');
    const pgDb = new LocalCacheDb({accountNumber: 2, codec: telegramRecordCodec});
    expect(pgDb.driverName).toBe('pglite');
    await pgDb.put('peers', {peer_id: '77', payload: {_: 'user', id: 77, first_name: 'PG'}});
    expect((await pgDb.get('peers', '77')).payload.first_name).toBe('PG');

    await db.close();
    await pgDb.close();
  });

  it('hydrates peersStore and dialogsStore immediately on cold start without overwriting fresher live data', async() => {
    const db = new LocalCacheDb({accountNumber: 1, dbName: nextDbName('cold-hydrate'), codec: telegramRecordCodec});
    const thumb = new Uint8Array([9, 8, 7, 6]);

    await persistDialogSnapshot({
      accountNumber: 1,
      db,
      immediate: true,
      peers: {
        101: {_: 'user', id: 101, first_name: 'Cached Alice', photo: {stripped_thumb: thumb}},
        202: {_: 'user', id: 202, first_name: 'Cached Bob'}
      },
      dialogs: [
        {_: 'dialog', peerId: 101, folder_id: 0, index_0: 300, unread_count: 1},
        {_: 'dialog', peerId: 202, folder_id: 0, index_0: 900, unread_count: 5}
      ]
    });

    const peersStore = createPeersStore();
    const dialogsStore = createDialogsStore();

    // Pre-seed peer 202 with fresher live data to verify cold cache does NOT clobber it
    peersStore.reconcilePeer(202, {_: 'user', id: 202, first_name: 'Live Bob'});
    dialogsStore.reconcileDialog(202, {_: 'dialog', peerId: 202, folder_id: 0, index_0: 950, unread_count: 0});

    const result = await hydrateColdStart({accountNumber: 1, peersStore, dialogsStore, db});
    expect(result).toEqual({
      hydrated: true,
      peersCount: 1,
      dialogsCount: 1
    });

    // Cached Alice hydrated with Uint8Array preserved
    const alice = peersStore.getPeer(101);
    expect(alice.first_name).toBe('Cached Alice');
    expect(ArrayBuffer.isView(alice.photo.stripped_thumb)).toBe(true);
    expect(Object.prototype.toString.call(alice.photo.stripped_thumb)).toBe('[object Uint8Array]');
    expect(Array.from(alice.photo.stripped_thumb)).toEqual([9, 8, 7, 6]);

    // Live Bob preserved untouched
    expect(peersStore.getPeer(202).first_name).toBe('Live Bob');
    expect(dialogsStore.getDialog(202).unread_count).toBe(0);

    // Folder dialogs sorted descending by index_0
    const folderDialogs = dialogsStore.getFolderDialogs(0);
    expect(folderDialogs.map((d) => d.peerId)).toEqual([202, 101]);

    await db.close();
  });

  it('batches idle-scheduled background dialog/message writes and supports deletion & reading', async() => {
    const db = new LocalCacheDb({accountNumber: 1, dbName: nextDbName('bg-persist'), codec: telegramRecordCodec});

    // Non-blocking background writes coalesce before flush
    persistDialogSnapshot({
      accountNumber: 1,
      db,
      dialogs: [{_: 'dialog', peerId: 500, folder_id: 0, index_0: 100, unread_count: 1}]
    });
    persistDialogSnapshot({
      accountNumber: 1,
      db,
      dialogs: [{_: 'dialog', peerId: 500, folder_id: 0, index_0: 250, unread_count: 2}]
    });
    persistMessagesSnapshot({
      accountNumber: 1,
      db,
      peerId: 500,
      messages: [
        {_: 'message', id: 1, mid: 1, peerId: 500, date: 100, message: 'Old'},
        {_: 'message', id: 2, mid: 2, peerId: 500, date: 200, message: 'New'}
      ]
    });

    const flushed = await flushPendingSnapshots(1, db);
    expect(flushed.flushed).toBe(true);
    expect(flushed.dialogs).toBe(1);
    expect(flushed.messages).toBe(2);

    const storedDialog = await db.get('dialogs', '500');
    expect(storedDialog.payload.unread_count).toBe(2);
    expect(storedDialog.index_key).toBe(250);

    const recentMessages = await readCachedMessages({accountNumber: 1, peerId: 500, db});
    expect(recentMessages.map((m) => m.mid)).toEqual([2, 1]);

    // Deleting a dropped dialog removes it from cache
    await deleteDialogSnapshot({accountNumber: 1, peerId: 500, db, immediate: true});
    expect(await db.get('dialogs', '500')).toBeUndefined();

    // Account clear wipes all tables
    expect(await clearAccountLocalCache(1, db)).toBe(true);
    expect(await readCachedMessages({accountNumber: 1, peerId: 500, db})).toEqual([]);

    await db.close();
  });

  it('recovers gracefully on schema version bumps and storage driver failures without throwing', async() => {
    const dbName = nextDbName('schema-recovery');
    const v1 = new LocalCacheDb({accountNumber: 1, dbName, schemaVersion: 1, codec: telegramRecordCodec});
    await v1.ensureSchemaVersion();
    await v1.put('dialogs', {
      folder_id: 0,
      peer_id: '999',
      index_key: 10,
      payload: {_: 'dialog', peerId: 999, index_0: 10}
    });
    await v1.close();

    // Non-destructive v1 -> v2 schema migration preserves existing dialogs
    const v2 = new LocalCacheDb({accountNumber: 1, dbName, schemaVersion: 2, codec: telegramRecordCodec});
    const peersStore = createPeersStore();
    const dialogsStore = createDialogsStore();
    const bumpResult = await hydrateColdStart({accountNumber: 1, peersStore, dialogsStore, db: v2});
    expect(bumpResult.hydrated).toBe(true);
    expect(await v2.getAll('dialogs')).toHaveLength(1);
    await v2.close();

    // Unsupported/incompatible future jump (e.g. schemaVersion: 99) -> resets cleanly
    const v99 = new LocalCacheDb({accountNumber: 1, dbName, schemaVersion: 99, codec: telegramRecordCodec});
    const resetResult = await hydrateColdStart({accountNumber: 1, peersStore: createPeersStore(), dialogsStore: createDialogsStore(), db: v99});
    expect(resetResult.hydrated).toBe(false);
    expect(resetResult.reset).toBe(true);
    expect(await v99.getAll('dialogs')).toEqual([]);
    await v99.close();

    // Failing driver -> hydrateColdStart and persistDialogSnapshot never throw
    const brokenDriver = {
      name: 'broken',
      put: async() => { throw new Error('disk full'); },
      putMany: async() => { throw new Error('disk full'); },
      get: async() => { throw new Error('corrupt db'); },
      getAll: async() => { throw new Error('corrupt db'); },
      delete: async() => { throw new Error('corrupt db'); },
      clear: async() => { throw new Error('corrupt db'); },
      query: async() => { throw new Error('corrupt db'); },
      close: async() => {}
    };
    const brokenDb = new LocalCacheDb({accountNumber: 1, driver: brokenDriver, codec: telegramRecordCodec});

    const failHydrate = await hydrateColdStart({accountNumber: 1, peersStore, dialogsStore, db: brokenDb});
    expect(failHydrate.hydrated).toBe(false);
    expect(failHydrate.error).toBeInstanceOf(Error);

    const failPersist = await persistDialogSnapshot({
      accountNumber: 1,
      db: brokenDb,
      immediate: true,
      dialogs: [{_: 'dialog', peerId: 1, index_0: 1}]
    });
    expect(failPersist.flushed).toBe(false);
    expect(failPersist.error).toBeInstanceOf(Error);
  });

  it('paginates messages via by_peer_date and by_peer_thread_date cursors with exact tie-breaking', async() => {
    const db = new LocalCacheDb({accountNumber: 1, dbName: nextDbName('cursor-page'), codec: telegramRecordCodec});
    await db.ensureSchemaVersion();

    // Include same-timestamp messages (mids 2, 10, 11 at date=1000) to verify numeric mid tie-breaking
    const msgs = [
      {peer_id: '501', mid: 1, date: 900, payload: {_: 'message', id: 1, mid: 1, peerId: 501, date: 900, message: 'm1'}},
      {peer_id: '501', mid: 2, date: 1000, payload: {_: 'message', id: 2, mid: 2, peerId: 501, date: 1000, message: 'm2'}},
      {peer_id: '501', mid: 10, date: 1000, payload: {_: 'message', id: 10, mid: 10, peerId: 501, date: 1000, message: 'm10'}},
      {peer_id: '501', mid: 11, date: 1000, payload: {_: 'message', id: 11, mid: 11, peerId: 501, date: 1000, message: 'm11'}},
      {peer_id: '501', mid: 20, date: 2000, thread_id: 77, payload: {_: 'message', id: 20, mid: 20, peerId: 501, date: 2000, message: 't1'}},
      {peer_id: '501', mid: 21, date: 2100, thread_id: 77, payload: {_: 'message', id: 21, mid: 21, peerId: 501, date: 2100, message: 't2'}},
      {peer_id: '501', mid: 22, date: 2200, thread_id: 88, payload: {_: 'message', id: 22, mid: 22, peerId: 501, date: 2200, message: 'other-thread'}}
    ];
    await db.putMany('messages', msgs);

    const page1 = await db.readCachedMessagesPage({peerId: 501, offsetId: 20, limit: 2});
    expect(page1.map((m) => m.mid)).toEqual([11, 10]);

    const page2 = await db.readCachedMessagesPage({peerId: 501, offsetId: 10, limit: 2});
    expect(page2.map((m) => m.mid)).toEqual([2, 1]);

    const threadPage = await db.readCachedMessagesPage({peerId: 501, threadId: 77, limit: 5});
    expect(threadPage.map((m) => m.mid)).toEqual([21, 20]);

    // Single-transaction deletePeerMessagesByMids returns exact count of deleted keys
    const deleted = await db.deletePeerMessagesByMids(501, [2, 10, 9999]);
    expect(deleted).toBe(2);
    expect(await db.countPeerMessages(501)).toBe(5);

    await db.close();
  });

  it('caps search token write amplification while preserving arbitrary prefix recall via IDBKeyRange', async() => {
    const db = new LocalCacheDb({accountNumber: 1, dbName: nextDbName('prefix-range'), codec: telegramRecordCodec});
    await db.ensureSchemaVersion();

    const longMessage = {
      _: 'message',
      id: 1,
      mid: 1,
      peerId: 300,
      date: 1700000000,
      message: 'Supercalifragilistic architecture optimization benchmark database indexeddb'
    };
    const tokens = extractSearchTokens(longMessage, undefined, telegramRecordCodec);
    expect(tokens.length).toBeLessThanOrEqual(24);
    expect(tokens).toContain('supercalifragili');
    expect(tokens).toContain('sup');
    expect(tokens).not.toContain('supercalif');

    await db.put('messages', {peer_id: '300', mid: 1, date: 1700000000, payload: longMessage});

    // Mid-length prefix queries (not stored verbatim as tokens) still match via IDBKeyRange.bound
    for(const q of ['superc', 'archit', 'optimiz', 'indexe']) {
      const res = await db.searchCachedMessages({query: q, peerId: 300});
      expect(res.messages.map((m) => m.mid)).toEqual([1]);
    }

    await db.close();
  });

  it('batches persistFullPeer/persistForumTopics and hydrates top dialogs first on cold start', async() => {
    const db = new LocalCacheDb({accountNumber: 1, dbName: nextDbName('batch-cold'), codec: telegramRecordCodec});
    await db.ensureSchemaVersion();

    // Batched fullPeer + forumTopics are readable immediately before flush and persist in one flush
    await persistFullPeer(101, {_: 'userFull', id: 101, about: 'Batched bio'}, {db});
    await persistForumTopics(-10050, [{_: 'forumTopic', id: 1, title: 'General', peerId: -10050}], {db});
    await persistForumTopics(-10050, [{_: 'forumTopic', id: 2, title: 'Dev', peerId: -10050}], {db});

    expect((await readFullPeer(101, {db})).about).toBe('Batched bio');
    expect((await readForumTopics(-10050, {db})).map((t) => t.title).sort()).toEqual(['Dev', 'General']);

    const flushRes = await flushPendingSnapshots(1, db);
    expect(flushRes.flushed).toBe(true);
    expect(flushRes.fullPeers).toBe(1);
    expect(flushRes.forumTopics).toBe(2);

    // Re-persisting identical fullPeer & forumTopics should be deduplicated (0 IDB writes)
    await persistFullPeer(101, {_: 'userFull', id: 101, about: 'Batched bio'}, {db});
    await persistForumTopics(-10050, [{_: 'forumTopic', id: 1, title: 'General', peerId: -10050}], {db});
    const dedupFlush = await flushPendingSnapshots(1, db);
    expect(dedupFlush.flushed).toBe(false);

    // Seed 60 dialogs + 60 peers and verify cold start hydrates top 50 immediately via by_index_key cursor
    const dialogs = [];
    const peers = [];
    for(let i = 1; i <= 60; ++i) {
      dialogs.push({
        folder_id: 0,
        peer_id: String(i),
        index_key: i * 100,
        updated_at: i * 1000,
        payload: {_: 'dialog', peerId: i, folder_id: 0, index_0: i * 100}
      });
      peers.push({
        peer_id: String(i),
        updated_at: i * 1000,
        payload: {_: 'user', id: i, first_name: `User ${i}`}
      });
    }
    await db.putMany('dialogs', dialogs);
    await db.putMany('peers', peers);

    const peersStore = createPeersStore();
    const dialogsStore = createDialogsStore();
    const coldRes = await hydrateColdStart({accountNumber: 1, peersStore, dialogsStore, db, initialLimit: 50});
    expect(coldRes).toEqual({hydrated: true, peersCount: 50, dialogsCount: 50});
    // Top dialog (index_key 6000) is immediately present; dialog 1 (index_key 100) is deferred
    expect(dialogsStore.getDialog(60)).toBeTruthy();
    expect(peersStore.getPeer(60).first_name).toBe('User 60');
    expect(dialogsStore.getDialog(1)).toBeUndefined();

    // Deferred pass hydrates the remaining 10 dialogs + peers
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(dialogsStore.getDialog(1)).toBeTruthy();
    expect(peersStore.getPeer(1).first_name).toBe('User 1');

    await db.close();
  });
});
