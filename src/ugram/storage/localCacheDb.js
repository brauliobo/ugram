import {
  classifyMessageMediaKind,
  computeSearchCountersFromMessages,
  executeLocalCacheMessageSearch,
  executeLocalCacheMessagesPage,
  extractMessageThreadId,
  extractSearchTokens,
  selectMessageKeysToPrune
} from '@/ugram/storage/offlineSearch';

export const LOCAL_CACHE_SCHEMA_VERSION = 2;
export const LOCAL_CACHE_DB_PREFIX = 'ugram-local-cache-v1';

export const LOCAL_CACHE_TABLES = ['dialogs', 'peers', 'messages', 'meta', 'fullPeers', 'forumTopics'];

export const DEFAULT_LOCAL_CACHE_LIMITS = {
  maxDialogs: 1000,
  maxPeers: 3000,
  maxMessagesPerChat: 500,
  maxMessageChats: 200,
  maxTotalMessages: 50000,
  maxFullPeers: 500
};

export const LOCAL_CACHE_TABLE_SCHEMAS = {
  dialogs: {
    keyPath: 'peer_id',
    indexes: [
      {name: 'by_folder', keyPath: 'folder_id', options: {unique: false}},
      {name: 'by_index_key', keyPath: 'index_key', options: {unique: false}},
      {name: 'by_updated_at', keyPath: 'updated_at', options: {unique: false}}
    ]
  },
  peers: {
    keyPath: 'peer_id',
    indexes: [
      {name: 'by_updated_at', keyPath: 'updated_at', options: {unique: false}}
    ]
  },
  messages: {
    keyPath: 'key',
    indexes: [
      {name: 'by_peer_id', keyPath: 'peer_id', options: {unique: false}},
      {name: 'by_peer_date', keyPath: ['peer_id', 'date'], options: {unique: false}},
      {name: 'by_peer_thread_date', keyPath: ['peer_id', 'thread_id', 'date'], options: {unique: false}},
      {name: 'by_peer_media', keyPath: ['peer_id', 'media_kind', 'date'], options: {unique: false}},
      {name: 'by_token', keyPath: 'search_tokens', options: {unique: false, multiEntry: true}},
      {name: 'by_updated_at', keyPath: 'updated_at', options: {unique: false}}
    ]
  },
  fullPeers: {
    keyPath: 'peer_id',
    indexes: [
      {name: 'by_updated_at', keyPath: 'updated_at', options: {unique: false}}
    ]
  },
  forumTopics: {
    keyPath: 'key',
    indexes: [
      {name: 'by_peer_id', keyPath: 'peer_id', options: {unique: false}},
      {name: 'by_updated_at', keyPath: 'updated_at', options: {unique: false}}
    ]
  },
  meta: {
    keyPath: 'key',
    indexes: []
  }
};

const driverRegistry = new Map();
let defaultDriverName = 'idb';
const dbInstances = new Map();

function isValidTable(table) {
  return LOCAL_CACHE_TABLES.includes(table);
}

function assertValidTable(table) {
  if(!isValidTable(table)) {
    throw new Error(`[LocalCacheDb] Unknown table: ${String(table)}`);
  }
}

function isBinaryOrNativeCloneable(value) {
  if(ArrayBuffer.isView(value)) {
    return true;
  }
  const tag = Object.prototype.toString.call(value);
  return tag === '[object ArrayBuffer]' ||
    value instanceof Date ||
    value instanceof RegExp ||
    (typeof Blob !== 'undefined' && value instanceof Blob);
}

/**
 * Strips non-cloneable values (functions, symbols, circular refs) while keeping
 * TypedArrays (Uint8Array), ArrayBuffers, Dates, and Blobs completely intact.
 */
export function sanitizeForStructuredClone(value, seen = new WeakMap()) {
  if(value === null || value === undefined) {
    return value;
  }
  const type = typeof value;
  if(type === 'string' || type === 'number' || type === 'boolean' || type === 'bigint') {
    return value;
  }
  if(type === 'function' || type === 'symbol') {
    return undefined;
  }
  if(isBinaryOrNativeCloneable(value)) {
    return value;
  }
  if(seen.has(value)) {
    return seen.get(value);
  }
  if(Array.isArray(value)) {
    const out = [];
    seen.set(value, out);
    for(let i = 0; i < value.length; ++i) {
      out.push(sanitizeForStructuredClone(value[i], seen));
    }
    return out;
  }
  if(value instanceof Map) {
    const out = new Map();
    seen.set(value, out);
    for(const [k, v] of value.entries()) {
      const cleanK = sanitizeForStructuredClone(k, seen);
      const cleanV = sanitizeForStructuredClone(v, seen);
      if(cleanK !== undefined && cleanV !== undefined) {
        out.set(cleanK, cleanV);
      }
    }
    return out;
  }
  if(value instanceof Set) {
    const out = new Set();
    seen.set(value, out);
    for(const v of value.values()) {
      const cleanV = sanitizeForStructuredClone(v, seen);
      if(cleanV !== undefined) {
        out.add(cleanV);
      }
    }
    return out;
  }
  const out = {};
  seen.set(value, out);
  for(const key of Object.keys(value)) {
    const clean = sanitizeForStructuredClone(value[key], seen);
    if(clean !== undefined) {
      out[key] = clean;
    }
  }
  return out;
}

export function normalizeCacheRecord(table, record, now = Date.now()) {
  assertValidTable(table);
  if(!record || typeof record !== 'object') {
    throw new Error(`[LocalCacheDb] Invalid record for table "${table}"`);
  }
  const updatedAt = typeof record.updated_at === 'number' ? record.updated_at : now;

  if(table === 'dialogs') {
    const peerId = record.peer_id ?? record.payload?.peerId;
    if(peerId === undefined || peerId === null) {
      throw new Error('[LocalCacheDb] dialogs record requires peer_id');
    }
    return {
      folder_id: record.folder_id ?? record.payload?.folder_id ?? 0,
      peer_id: String(peerId),
      index_key: typeof record.index_key === 'number' ? record.index_key : 0,
      updated_at: updatedAt,
      payload: record.payload
    };
  }

  if(table === 'peers') {
    const peerId = record.peer_id ?? record.payload?.id;
    if(peerId === undefined || peerId === null) {
      throw new Error('[LocalCacheDb] peers record requires peer_id');
    }
    return {
      peer_id: String(peerId),
      updated_at: updatedAt,
      payload: record.payload
    };
  }

  if(table === 'messages') {
    const peerId = record.peer_id ?? record.payload?.peerId;
    const mid = record.mid ?? record.payload?.mid ?? record.payload?.id;
    if(peerId === undefined || peerId === null || mid === undefined || mid === null) {
      throw new Error('[LocalCacheDb] messages record requires peer_id and mid');
    }
    const peerKey = String(peerId);
    const numericMid = Number(mid);
    const threadId = record.thread_id !== undefined ? record.thread_id : extractMessageThreadId(record.payload);
    const mediaKind = record.media_kind !== undefined ?
      (record.media_kind || '') :
      (classifyMessageMediaKind(record.payload) || '');
    const searchTokens = Array.isArray(record.search_tokens) ?
      record.search_tokens :
      extractSearchTokens(record.payload);
    return {
      key: record.key || `${peerKey}:${mid}`,
      peer_id: peerKey,
      mid: Number.isNaN(numericMid) ? mid : numericMid,
      thread_id: threadId || 0,
      media_kind: mediaKind,
      search_tokens: searchTokens,
      date: typeof record.date === 'number' ? record.date : (record.payload?.date || 0),
      updated_at: updatedAt,
      payload: record.payload
    };
  }

  if(table === 'fullPeers') {
    const peerId = record.peer_id ?? record.payload?.id;
    if(peerId === undefined || peerId === null) {
      throw new Error('[LocalCacheDb] fullPeers record requires peer_id');
    }
    return {
      peer_id: String(peerId),
      updated_at: updatedAt,
      payload: record.payload
    };
  }

  if(table === 'forumTopics') {
    const peerId = record.peer_id ?? record.payload?.peerId;
    const topicId = record.topic_id ?? record.payload?.id;
    if(peerId === undefined || peerId === null || topicId === undefined || topicId === null) {
      throw new Error('[LocalCacheDb] forumTopics record requires peer_id and topic_id');
    }
    const peerKey = String(peerId);
    const numericTopicId = Number(topicId);
    return {
      key: record.key || `${peerKey}:${topicId}`,
      peer_id: peerKey,
      topic_id: Number.isNaN(numericTopicId) ? topicId : numericTopicId,
      updated_at: updatedAt,
      payload: record.payload
    };
  }

  // meta
  if(record.key === undefined || record.key === null) {
    throw new Error('[LocalCacheDb] meta record requires key');
  }
  return {
    key: String(record.key),
    value: record.value,
    updated_at: updatedAt
  };
}

export function applyQueryFilterAndSort(rows, options = {}) {
  let result = Array.isArray(rows) ? rows.slice() : [];
  const {where, orderBy, direction = 'desc', limit, offset = 0} = options || {};

  if(where && typeof where === 'object') {
    const entries = Object.entries(where);
    if(entries.length) {
      result = result.filter((row) => {
        for(const [field, expected] of entries) {
          if(typeof expected === 'function') {
            if(!expected(row[field], row)) return false;
          } else if(row[field] !== expected) {
            return false;
          }
        }
        return true;
      });
    }
  }

  if(orderBy) {
    const fields = Array.isArray(orderBy) ? orderBy : [orderBy];
    const dir = direction === 'asc' ? 1 : -1;
    result.sort((a, b) => {
      for(const field of fields) {
        const av = a[field] ?? 0;
        const bv = b[field] ?? 0;
        if(av < bv) return -1 * dir;
        if(av > bv) return 1 * dir;
      }
      return 0;
    });
  }

  if(offset > 0 || (typeof limit === 'number' && limit >= 0)) {
    const start = Math.max(0, offset || 0);
    const end = typeof limit === 'number' && limit >= 0 ? start + limit : undefined;
    result = result.slice(start, end);
  }

  return result;
}

function idbRequestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
  });
}

function idbIterateCursor(request, onCursor) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      const cursor = request.result;
      if(!cursor || onCursor(cursor) === false) {
        resolve();
        return;
      }
      cursor.continue();
    };
    request.onerror = () => reject(request.error || new Error('IndexedDB cursor failed'));
  });
}

function idbTransactionComplete(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

/**
 * Default IndexedDB driver. Uses structured clone natively so Uint8Array and
 * other binary fields are preserved without JSON serialization overhead.
 */
export function createIdbLocalCacheDriver(options = {}) {
  const dbName = options.dbName || `${LOCAL_CACHE_DB_PREFIX}-account-${options.accountNumber ?? 1}`;
  const idbVersion = options.idbVersion || options.schemaVersion || LOCAL_CACHE_SCHEMA_VERSION;
  const indexedDBRef = options.indexedDB || (typeof indexedDB !== 'undefined' ? indexedDB : undefined);

  let dbPromise = null;
  let dbInstance = null;
  let closed = false;

  const open = () => {
    if(closed) {
      return Promise.reject(new Error('[LocalCacheDb:idb] Driver is closed'));
    }
    if(dbInstance) {
      return Promise.resolve(dbInstance);
    }
    if(dbPromise) {
      return dbPromise;
    }
    if(!indexedDBRef) {
      return Promise.reject(new Error('[LocalCacheDb:idb] indexedDB is unavailable'));
    }

    dbPromise = new Promise((resolve, reject) => {
      let req;
      try {
        req = indexedDBRef.open(dbName, idbVersion);
      } catch(err) {
        dbPromise = null;
        reject(err);
        return;
      }

      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        const tx = event.target.transaction;
        for(const table of LOCAL_CACHE_TABLES) {
          const schema = LOCAL_CACHE_TABLE_SCHEMAS[table];
          let store;
          if(!db.objectStoreNames.contains(table)) {
            store = db.createObjectStore(table, {keyPath: schema.keyPath});
          } else {
            store = tx.objectStore(table);
          }
          for(const idx of schema.indexes) {
            if(!store.indexNames.contains(idx.name)) {
              store.createIndex(idx.name, idx.keyPath, idx.options);
            }
          }
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbInstance = null;
          dbPromise = null;
        };
        db.onclose = () => {
          dbInstance = null;
          dbPromise = null;
        };
        dbInstance = db;
        resolve(db);
      };

      req.onerror = () => {
        dbPromise = null;
        reject(req.error || new Error('[LocalCacheDb:idb] Failed to open database'));
      };

      req.onblocked = () => {
        dbPromise = null;
        reject(new Error('[LocalCacheDb:idb] Database open blocked'));
      };
    });

    return dbPromise;
  };

  const putWithCloneFallback = (store, record) => {
    try {
      store.put(record);
    } catch(err) {
      if(err && err.name === 'DataCloneError') {
        store.put(sanitizeForStructuredClone(record));
      } else {
        throw err;
      }
    }
  };

  return {
    name: 'idb',
    dbName,

    async put(table, record) {
      assertValidTable(table);
      const db = await open();
      const tx = db.transaction(table, 'readwrite');
      putWithCloneFallback(tx.objectStore(table), record);
      await idbTransactionComplete(tx);
    },

    async putMany(table, records) {
      assertValidTable(table);
      if(!records || !records.length) {
        return;
      }
      const db = await open();
      const tx = db.transaction(table, 'readwrite');
      const store = tx.objectStore(table);
      for(let i = 0; i < records.length; ++i) {
        putWithCloneFallback(store, records[i]);
      }
      await idbTransactionComplete(tx);
    },

    async get(table, key) {
      assertValidTable(table);
      const db = await open();
      const tx = db.transaction(table, 'readonly');
      return await idbRequestToPromise(tx.objectStore(table).get(String(key)));
    },

    async getAll(table) {
      assertValidTable(table);
      const db = await open();
      const tx = db.transaction(table, 'readonly');
      return (await idbRequestToPromise(tx.objectStore(table).getAll())) || [];
    },

    async count(table, indexName, key) {
      assertValidTable(table);
      const db = await open();
      const tx = db.transaction(table, 'readonly');
      const store = tx.objectStore(table);
      const target = indexName ? store.index(indexName) : store;
      return (await idbRequestToPromise(key !== undefined ? target.count(key) : target.count())) || 0;
    },

    async deleteOldestByIndex(table, indexName, excess, {tieBreakField} = {}) {
      assertValidTable(table);
      if(excess <= 0) {
        return 0;
      }
      const db = await open();
      if(!tieBreakField) {
        const tx = db.transaction(table, 'readwrite');
        const store = tx.objectStore(table);
        let deleted = 0;
        await idbIterateCursor(store.index(indexName).openKeyCursor(null, 'next'), (cursor) => {
          if(deleted >= excess) return false;
          store.delete(cursor.primaryKey);
          ++deleted;
        });
        await idbTransactionComplete(tx);
        return deleted;
      }

      const readTx = db.transaction(table, 'readonly');
      const readIndex = readTx.objectStore(table).index(indexName);
      const candidateKeys = [];
      let boundaryKey;
      let hasBoundaryTie = false;
      await idbIterateCursor(readIndex.openKeyCursor(null, 'next'), (cursor) => {
        if(candidateKeys.length < excess) {
          candidateKeys.push(cursor.primaryKey);
          boundaryKey = cursor.key;
          return;
        }
        if(cursor.key === boundaryKey) {
          hasBoundaryTie = true;
        }
        return false;
      });

      let keysToRemove = candidateKeys;
      if(hasBoundaryTie) {
        const meta = [];
        const metaTx = db.transaction(table, 'readonly');
        await idbIterateCursor(metaTx.objectStore(table).openCursor(), (cursor) => {
          const val = cursor.value;
          meta.push({
            primaryKey: cursor.primaryKey,
            updated_at: val.updated_at || 0,
            tieBreak: val[tieBreakField] || 0
          });
        });
        meta.sort((a, b) => (a.updated_at - b.updated_at) || (a.tieBreak - b.tieBreak));
        keysToRemove = meta.slice(0, excess).map((row) => row.primaryKey);
      }
      if(!keysToRemove.length) {
        return 0;
      }
      const delTx = db.transaction(table, 'readwrite');
      const delStore = delTx.objectStore(table);
      for(let i = 0; i < keysToRemove.length; ++i) {
        delStore.delete(keysToRemove[i]);
      }
      await idbTransactionComplete(delTx);
      return keysToRemove.length;
    },

    async scanMessageMeta() {
      const db = await open();
      const tx = db.transaction('messages', 'readonly');
      const rows = [];
      await idbIterateCursor(tx.objectStore('messages').openCursor(), (cursor) => {
        const val = cursor.value;
        rows.push({
          key: val.key,
          peer_id: val.peer_id,
          mid: val.mid,
          date: val.date,
          updated_at: val.updated_at
        });
      });
      return rows;
    },

    async delete(table, key) {
      assertValidTable(table);
      const db = await open();
      const tx = db.transaction(table, 'readwrite');
      tx.objectStore(table).delete(String(key));
      await idbTransactionComplete(tx);
    },

    async deleteMany(table, keys) {
      assertValidTable(table);
      if(!keys || !keys.length) {
        return;
      }
      const db = await open();
      const tx = db.transaction(table, 'readwrite');
      const store = tx.objectStore(table);
      for(let i = 0; i < keys.length; ++i) {
        store.delete(String(keys[i]));
      }
      await idbTransactionComplete(tx);
    },

    async clear(table) {
      const db = await open();
      const tables = table ? [table] : LOCAL_CACHE_TABLES;
      for(const t of tables) {
        assertValidTable(t);
      }
      const tx = db.transaction(tables, 'readwrite');
      for(const t of tables) {
        tx.objectStore(t).clear();
      }
      await idbTransactionComplete(tx);
    },

    async query(table, queryOptions = {}) {
      assertValidTable(table);
      const db = await open();
      const tx = db.transaction(table, 'readonly');
      const store = tx.objectStore(table);
      let rows;

      // Fast-path indexed lookups for common equality filters
      const where = queryOptions?.where;
      if(table === 'messages' && where && typeof where.peer_id === 'string' && Object.keys(where).length === 1) {
        rows = await idbRequestToPromise(store.index('by_peer_id').getAll(where.peer_id));
      } else if(table === 'forumTopics' && where && typeof where.peer_id === 'string' && Object.keys(where).length === 1) {
        rows = await idbRequestToPromise(store.index('by_peer_id').getAll(where.peer_id));
      } else if(table === 'dialogs' && where && typeof where.folder_id === 'number' && Object.keys(where).length === 1) {
        rows = await idbRequestToPromise(store.index('by_folder').getAll(where.folder_id));
      } else {
        rows = await idbRequestToPromise(store.getAll());
      }

      return applyQueryFilterAndSort(rows || [], queryOptions);
    },

    async getMessagesByToken(token) {
      const db = await open();
      const tx = db.transaction('messages', 'readonly');
      const store = tx.objectStore('messages');
      if(!store.indexNames.contains('by_token')) {
        return (await idbRequestToPromise(store.getAll())) || [];
      }
      return (await idbRequestToPromise(store.index('by_token').getAll(token))) || [];
    },

    async getMessagesByPeerMedia(peerId, mediaKind) {
      const db = await open();
      const tx = db.transaction('messages', 'readonly');
      const store = tx.objectStore('messages');
      if(store.indexNames.contains('by_peer_media') && typeof IDBKeyRange !== 'undefined') {
        const range = IDBKeyRange.bound([String(peerId), mediaKind, -Infinity], [String(peerId), mediaKind, Infinity]);
        return (await idbRequestToPromise(store.index('by_peer_media').getAll(range))) || [];
      }
      return (await idbRequestToPromise(store.index('by_peer_id').getAll(String(peerId)))) || [];
    },

    async close() {
      closed = true;
      if(dbInstance) {
        dbInstance.close();
        dbInstance = null;
      }
      dbPromise = null;
    }
  };
}

export function registerLocalCacheDriver(name, factory) {
  if(!name || typeof name !== 'string') {
    throw new Error('[LocalCacheDb] Driver name must be a non-empty string');
  }
  if(typeof factory !== 'function') {
    throw new Error(`[LocalCacheDb] Driver factory for "${name}" must be a function`);
  }
  driverRegistry.set(name, factory);
}

export function unregisterLocalCacheDriver(name) {
  if(name === 'idb') {
    return false;
  }
  return driverRegistry.delete(name);
}

export function getRegisteredLocalCacheDrivers() {
  return Array.from(driverRegistry.keys());
}

export function setDefaultLocalCacheDriver(name) {
  if(!driverRegistry.has(name)) {
    throw new Error(`[LocalCacheDb] Driver "${name}" is not registered`);
  }
  defaultDriverName = name;
}

export function getDefaultLocalCacheDriver() {
  return defaultDriverName;
}

// Register built-in IndexedDB driver
registerLocalCacheDriver('idb', createIdbLocalCacheDriver);

export class LocalCacheDb {
  constructor(options = {}) {
    this.accountNumber = options.accountNumber ?? 1;
    this.schemaVersion = options.schemaVersion ?? LOCAL_CACHE_SCHEMA_VERSION;
    this.limits = Object.assign({}, DEFAULT_LOCAL_CACHE_LIMITS, options.limits);
    this.dbName = options.dbName || `${LOCAL_CACHE_DB_PREFIX}-account-${this.accountNumber}`;
    this._schemaChecked = false;
    this.protectedPeerIds = new Set();

    if(options.driver) {
      this.driver = options.driver;
      this.driverName = options.driver.name || options.driverName || 'custom';
    } else {
      const requestedName = options.driverName || defaultDriverName;
      const factory = driverRegistry.get(requestedName);
      if(!factory) {
        throw new Error(`[LocalCacheDb] Driver "${requestedName}" is not registered`);
      }
      this.driverName = requestedName;
      this.driver = factory({
        accountNumber: this.accountNumber,
        dbName: this.dbName,
        schemaVersion: this.schemaVersion,
        schema: LOCAL_CACHE_TABLE_SCHEMAS,
        indexedDB: options.indexedDB
      });
    }
  }

  async ensureSchemaVersion() {
    if(this._schemaChecked) {
      return {ok: true, reset: false};
    }
    const existing = await this.get('meta', 'schema_version');
    if(existing && existing.value === this.schemaVersion) {
      this._schemaChecked = true;
      return {ok: true, reset: false};
    }
    // Non-destructive v1 -> v2 migration: preserve dialogs, peers, and messages; backfill v2 message indexes
    if(existing && existing.value === 1 && this.schemaVersion === 2) {
      const existingMessages = await this.getAll('messages');
      const toBackfill = [];
      for(const row of existingMessages) {
        if(row && (!Array.isArray(row.search_tokens) || row.media_kind === undefined || row.thread_id === undefined)) {
          toBackfill.push(normalizeCacheRecord('messages', row, row.updated_at));
        }
      }
      if(toBackfill.length) {
        await this.driver.putMany('messages', toBackfill);
      }
      await this.put('meta', {
        key: 'schema_version',
        value: this.schemaVersion,
        updated_at: Date.now()
      });
      this._schemaChecked = true;
      return {ok: true, reset: false, migratedFrom: 1};
    }
    if(existing && existing.value !== this.schemaVersion) {
      await Promise.all([
        this.clear('dialogs'),
        this.clear('peers'),
        this.clear('messages')
      ]);
      await this.put('meta', {
        key: 'schema_version',
        value: this.schemaVersion,
        updated_at: Date.now()
      });
      this._schemaChecked = true;
      return {ok: true, reset: true};
    }
    await this.put('meta', {
      key: 'schema_version',
      value: this.schemaVersion,
      updated_at: Date.now()
    });
    this._schemaChecked = true;
    return {ok: true, reset: false};
  }

  async put(table, record) {
    const normalized = normalizeCacheRecord(table, record);
    return this.driver.put(table, normalized);
  }

  async putMany(table, records) {
    if(!records || !records.length) {
      return;
    }
    const now = Date.now();
    const normalized = records.map((record) => normalizeCacheRecord(table, record, now));
    return this.driver.putMany(table, normalized);
  }

  async get(table, key) {
    assertValidTable(table);
    return this.driver.get(table, String(key));
  }

  async getAll(table) {
    assertValidTable(table);
    const rows = await this.driver.getAll(table);
    return Array.isArray(rows) ? rows : [];
  }

  async count(table) {
    assertValidTable(table);
    if(typeof this.driver.count === 'function') {
      return (await this.driver.count(table)) || 0;
    }
    const rows = await this.getAll(table);
    return rows.length;
  }

  async delete(table, key) {
    assertValidTable(table);
    return this.driver.delete(table, String(key));
  }

  async deleteMany(table, keys) {
    assertValidTable(table);
    if(!keys || !keys.length) {
      return;
    }
    const stringKeys = keys.map((key) => String(key));
    if(typeof this.driver.deleteMany === 'function') {
      return this.driver.deleteMany(table, stringKeys);
    }
    await Promise.all(stringKeys.map((key) => this.driver.delete(table, key)));
  }

  async clear(table) {
    if(table !== undefined) {
      assertValidTable(table);
    }
    return this.driver.clear(table);
  }

  async query(table, options = {}) {
    assertValidTable(table);
    if(typeof this.driver.query === 'function') {
      return this.driver.query(table, options);
    }
    const rows = await this.getAll(table);
    return applyQueryFilterAndSort(rows, options);
  }

  readCachedMessagesPage(options) {
    return executeLocalCacheMessagesPage(this, options);
  }

  searchCachedMessages(options) {
    return executeLocalCacheMessageSearch(this, options);
  }

  async getCachedSearchCounters({peerId, threadId, filters = []} = {}) {
    if(peerId === undefined || peerId === null) {
      return computeSearchCountersFromMessages([], filters);
    }
    await this.ensureSchemaVersion();
    const rows = await this.query('messages', {where: {peer_id: String(peerId)}});
    const messages = rows.map((row) => row.payload).filter(Boolean);
    return computeSearchCountersFromMessages(messages, filters, {threadId});
  }

  async persistFullPeer(peerId, fullPeer) {
    if(peerId === undefined || peerId === null || !fullPeer) return;
    await this.ensureSchemaVersion();
    await this.put('fullPeers', {peer_id: String(peerId), payload: fullPeer});
  }

  async readFullPeer(peerId) {
    if(peerId === undefined || peerId === null) return undefined;
    await this.ensureSchemaVersion();
    const row = await this.get('fullPeers', String(peerId));
    return row?.payload;
  }

  async persistForumTopics(peerId, topics) {
    if(peerId === undefined || peerId === null || !Array.isArray(topics) || !topics.length) return;
    await this.ensureSchemaVersion();
    const peerKey = String(peerId);
    const records = topics
      .filter((topic) => topic && topic.id !== undefined)
      .map((topic) => ({peer_id: peerKey, topic_id: topic.id, payload: topic}));
    if(records.length) {
      await this.putMany('forumTopics', records);
    }
  }

  async readForumTopics(peerId) {
    if(peerId === undefined || peerId === null) return [];
    await this.ensureSchemaVersion();
    const rows = await this.query('forumTopics', {where: {peer_id: String(peerId)}});
    return rows.map((row) => row.payload).filter(Boolean);
  }

  setProtectedPeers(peerIds = []) {
    const next = new Set();
    if(peerIds) for(const id of peerIds) if(id !== undefined && id !== null) next.add(String(id));
    this.protectedPeerIds = next;
    return Array.from(next);
  }

  async countPeerMessages(peerId) {
    if(peerId === undefined || peerId === null) return 0;
    await this.ensureSchemaVersion();
    const peerKey = String(peerId);
    if(typeof this.driver.count === 'function' && this.driver.count.length >= 2) {
      return (await this.driver.count('messages', 'by_peer_id', peerKey)) || 0;
    }
    return (await this.query('messages', {where: {peer_id: peerKey}})).length;
  }

  async clearPeerMessages(peerId) {
    if(peerId === undefined || peerId === null) return 0;
    await this.ensureSchemaVersion();
    const rows = await this.query('messages', {where: {peer_id: String(peerId)}});
    if(!rows.length) return 0;
    await this.deleteMany('messages', rows.map((row) => row.key));
    return rows.length;
  }

  async deletePeerMessagesByMids(peerId, mids) {
    if(peerId === undefined || peerId === null || !mids) return 0;
    const list = Array.isArray(mids) ? mids : [mids];
    const peerKey = String(peerId);
    const keys = [...new Set(list.filter((mid) => mid !== undefined && mid !== null).map((mid) => `${peerKey}:${mid}`))];
    if(!keys.length) return 0;
    await this.ensureSchemaVersion();
    const existing = (await Promise.all(keys.map(async(key) => ((await this.get('messages', key)) ? key : null)))).filter(Boolean);
    if(!existing.length) return 0;
    await this.deleteMany('messages', existing);
    return existing.length;
  }

  async _pruneByUpdatedAt(table, maxRows, tieBreakField) {
    if(!(maxRows >= 0)) return 0;
    if(typeof this.driver.count === 'function') {
      const total = await this.driver.count(table);
      if(total <= maxRows) return 0;
      const excess = total - maxRows;
      if(typeof this.driver.deleteOldestByIndex === 'function') {
        return await this.driver.deleteOldestByIndex(table, 'by_updated_at', excess, tieBreakField ? {tieBreakField} : undefined);
      }
    }
    const rows = await this.getAll(table);
    if(rows.length <= maxRows) return 0;
    rows.sort((a, b) => (b.updated_at - a.updated_at) || (tieBreakField ? ((b[tieBreakField] || 0) - (a[tieBreakField] || 0)) : 0));
    const toRemove = rows.slice(maxRows);
    const keyField = LOCAL_CACHE_TABLE_SCHEMAS[table].keyPath;
    await this.deleteMany(table, toRemove.map((row) => row[keyField]));
    return toRemove.length;
  }

  /**
   * Enforces bounded per-table LRU caps across dialogs, peers, fullPeers, and messages.
   */
  async prune(customLimits) {
    const limits = Object.assign({protectedPeerIds: this.protectedPeerIds}, this.limits, customLimits);
    const prunedDialogs = await this._pruneByUpdatedAt('dialogs', limits.maxDialogs, 'index_key');
    const prunedPeers = await this._pruneByUpdatedAt('peers', limits.maxPeers);
    await this._pruneByUpdatedAt('fullPeers', limits.maxFullPeers ?? DEFAULT_LOCAL_CACHE_LIMITS.maxFullPeers);
    let prunedMessages = 0;

    // Prune messages (per-chat cap, max chats cap, and global maxTotalMessages cap)
    if(limits.maxMessageChats >= 0 && limits.maxMessagesPerChat >= 0) {
      let skipMessages = false;
      if(typeof this.driver.count === 'function') {
        const totalMessages = await this.driver.count('messages');
        const withinTotal = !(limits.maxTotalMessages >= 0) || totalMessages <= limits.maxTotalMessages;
        if(
          totalMessages === 0 ||
          (withinTotal && totalMessages <= limits.maxMessagesPerChat && totalMessages <= limits.maxMessageChats)
        ) {
          skipMessages = true;
        }
      }
      if(!skipMessages) {
        const messages = typeof this.driver.scanMessageMeta === 'function' ?
          await this.driver.scanMessageMeta() :
          await this.getAll('messages');
        const keysToDelete = selectMessageKeysToPrune(messages, limits);
        if(keysToDelete.length) {
          await this.deleteMany('messages', keysToDelete);
          prunedMessages = keysToDelete.length;
        }
      }
    }

    return {prunedDialogs, prunedPeers, prunedMessages};
  }

  async close() {
    this._schemaChecked = false;
    if(typeof this.driver.close === 'function') {
      await this.driver.close();
    }
  }
}

export function getLocalCacheDb(accountNumber = 1, options = {}) {
  const driverName = options.driverName || defaultDriverName;
  const cacheKey = `${accountNumber}:${driverName}:${options.dbName || ''}`;
  let instance = dbInstances.get(cacheKey);
  if(!instance) {
    instance = new LocalCacheDb(Object.assign({accountNumber, driverName}, options));
    dbInstances.set(cacheKey, instance);
  }
  return instance;
}

export async function resetLocalCacheDbInstances() {
  const instances = Array.from(dbInstances.values());
  dbInstances.clear();
  await Promise.all(instances.map((instance) => instance.close().catch(() => {})));
}
