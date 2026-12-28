export const LOCAL_CACHE_SCHEMA_VERSION = 1;
export const LOCAL_CACHE_DB_PREFIX = 'ugram-local-cache-v1';

export const LOCAL_CACHE_TABLES = ['dialogs', 'peers', 'messages', 'meta'];

export const DEFAULT_LOCAL_CACHE_LIMITS = {
  maxDialogs: 500,
  maxPeers: 1000,
  maxMessagesPerChat: 50,
  maxMessageChats: 30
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
    return {
      key: record.key || `${peerKey}:${mid}`,
      peer_id: peerKey,
      mid: Number.isNaN(numericMid) ? mid : numericMid,
      date: typeof record.date === 'number' ? record.date : (record.payload?.date || 0),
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
  const idbVersion = options.idbVersion || LOCAL_CACHE_SCHEMA_VERSION;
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

    async count(table) {
      assertValidTable(table);
      const db = await open();
      const tx = db.transaction(table, 'readonly');
      return (await idbRequestToPromise(tx.objectStore(table).count())) || 0;
    },

    async deleteOldestByIndex(table, indexName, excess, {tieBreakField} = {}) {
      assertValidTable(table);
      if(excess <= 0) {
        return 0;
      }
      const db = await open();
      if(!tieBreakField) {
        // Fast zero-deserialization path: openKeyCursor yields only index key + primary key
        const tx = db.transaction(table, 'readwrite');
        const store = tx.objectStore(table);
        const index = store.index(indexName);
        let deleted = 0;
        await new Promise((resolve, reject) => {
          const req = index.openKeyCursor(null, 'next');
          req.onsuccess = () => {
            const cursor = req.result;
            if(!cursor || deleted >= excess) {
              resolve();
              return;
            }
            store.delete(cursor.primaryKey);
            ++deleted;
            cursor.continue();
          };
          req.onerror = () => reject(req.error || new Error('IndexedDB key cursor failed'));
        });
        await idbTransactionComplete(tx);
        return deleted;
      }

      // Tie-break-safe cursor scan: read primary keys via openKeyCursor first to check
      // whether a tie exists at the cutoff boundary; if no tie, delete directly without
      // reading full record payloads.
      const readTx = db.transaction(table, 'readonly');
      const readStore = readTx.objectStore(table);
      const readIndex = readStore.index(indexName);
      const candidateKeys = [];
      let boundaryKey;
      let hasBoundaryTie = false;
      await new Promise((resolve, reject) => {
        const req = readIndex.openKeyCursor(null, 'next');
        req.onsuccess = () => {
          const cursor = req.result;
          if(!cursor) {
            resolve();
            return;
          }
          if(candidateKeys.length < excess) {
            candidateKeys.push(cursor.primaryKey);
            boundaryKey = cursor.key;
            cursor.continue();
            return;
          }
          // Check the very next entry past cutoff for an updated_at tie
          if(cursor.key === boundaryKey) {
            hasBoundaryTie = true;
          }
          resolve();
        };
        req.onerror = () => reject(req.error || new Error('IndexedDB key cursor failed'));
      });

      if(!hasBoundaryTie) {
        if(!candidateKeys.length) {
          return 0;
        }
        const writeTx = db.transaction(table, 'readwrite');
        const writeStore = writeTx.objectStore(table);
        for(let i = 0; i < candidateKeys.length; ++i) {
          writeStore.delete(candidateKeys[i]);
        }
        await idbTransactionComplete(writeTx);
        return candidateKeys.length;
      }

      // Boundary tie fallback: scan minimal metadata via cursor (dropping payloads immediately)
      const meta = [];
      const metaTx = db.transaction(table, 'readonly');
      const metaStore = metaTx.objectStore(table);
      await new Promise((resolve, reject) => {
        const req = metaStore.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if(!cursor) {
            resolve();
            return;
          }
          const val = cursor.value;
          meta.push({
            primaryKey: cursor.primaryKey,
            updated_at: val.updated_at || 0,
            tieBreak: val[tieBreakField] || 0
          });
          cursor.continue();
        };
        req.onerror = () => reject(req.error || new Error('IndexedDB cursor failed'));
      });
      meta.sort((a, b) => (a.updated_at - b.updated_at) || (a.tieBreak - b.tieBreak));
      const keysToRemove = meta.slice(0, excess).map((row) => row.primaryKey);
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
      const store = tx.objectStore('messages');
      const rows = [];
      await new Promise((resolve, reject) => {
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if(!cursor) {
            resolve();
            return;
          }
          const val = cursor.value;
          rows.push({
            key: val.key,
            peer_id: val.peer_id,
            mid: val.mid,
            date: val.date,
            updated_at: val.updated_at
          });
          cursor.continue();
        };
        req.onerror = () => reject(req.error || new Error('IndexedDB message cursor failed'));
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
      } else if(table === 'dialogs' && where && typeof where.folder_id === 'number' && Object.keys(where).length === 1) {
        rows = await idbRequestToPromise(store.index('by_folder').getAll(where.folder_id));
      } else {
        rows = await idbRequestToPromise(store.getAll());
      }

      return applyQueryFilterAndSort(rows || [], queryOptions);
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
    if(!existing || existing.value !== this.schemaVersion) {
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
      return {ok: true, reset: !!existing};
    }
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

  /**
   * Enforces bounded per-table LRU caps:
   * - dialogs: max `maxDialogs` (default 500) by updated_at desc, index_key desc
   * - peers: max `maxPeers` (default 1000) by updated_at desc
   * - messages: max `maxMessagesPerChat` (default 50) across top `maxMessageChats` (default 30) chats
   */
  async prune(customLimits) {
    const limits = Object.assign({}, this.limits, customLimits);
    let prunedDialogs = 0;
    let prunedPeers = 0;
    let prunedMessages = 0;

    // 1. Prune dialogs (O(1) count short-circuit + cursor-based deletion when over limit)
    if(limits.maxDialogs >= 0) {
      const hasFastCount = typeof this.driver.count === 'function';
      if(hasFastCount) {
        const totalDialogs = await this.driver.count('dialogs');
        if(totalDialogs > limits.maxDialogs) {
          const excess = totalDialogs - limits.maxDialogs;
          if(typeof this.driver.deleteOldestByIndex === 'function') {
            prunedDialogs = await this.driver.deleteOldestByIndex('dialogs', 'by_updated_at', excess, {
              tieBreakField: 'index_key'
            });
          } else {
            const dialogs = await this.getAll('dialogs');
            if(dialogs.length > limits.maxDialogs) {
              dialogs.sort((a, b) => (b.updated_at - a.updated_at) || (b.index_key - a.index_key));
              const toRemove = dialogs.slice(limits.maxDialogs);
              await this.deleteMany('dialogs', toRemove.map((row) => row.peer_id));
              prunedDialogs = toRemove.length;
            }
          }
        }
      } else {
        const dialogs = await this.getAll('dialogs');
        if(dialogs.length > limits.maxDialogs) {
          dialogs.sort((a, b) => (b.updated_at - a.updated_at) || (b.index_key - a.index_key));
          const toRemove = dialogs.slice(limits.maxDialogs);
          await this.deleteMany('dialogs', toRemove.map((row) => row.peer_id));
          prunedDialogs = toRemove.length;
        }
      }
    }

    // 2. Prune peers (O(1) count short-circuit + zero-deserialization key cursor when over limit)
    if(limits.maxPeers >= 0) {
      const hasFastCount = typeof this.driver.count === 'function';
      if(hasFastCount) {
        const totalPeers = await this.driver.count('peers');
        if(totalPeers > limits.maxPeers) {
          const excess = totalPeers - limits.maxPeers;
          if(typeof this.driver.deleteOldestByIndex === 'function') {
            prunedPeers = await this.driver.deleteOldestByIndex('peers', 'by_updated_at', excess);
          } else {
            const peers = await this.getAll('peers');
            if(peers.length > limits.maxPeers) {
              peers.sort((a, b) => b.updated_at - a.updated_at);
              const toRemove = peers.slice(limits.maxPeers);
              await this.deleteMany('peers', toRemove.map((row) => row.peer_id));
              prunedPeers = toRemove.length;
            }
          }
        }
      } else {
        const peers = await this.getAll('peers');
        if(peers.length > limits.maxPeers) {
          peers.sort((a, b) => b.updated_at - a.updated_at);
          const toRemove = peers.slice(limits.maxPeers);
          await this.deleteMany('peers', toRemove.map((row) => row.peer_id));
          prunedPeers = toRemove.length;
        }
      }
    }

    // 3. Prune messages (O(1) count short-circuit + lightweight metadata cursor scan)
    if(limits.maxMessageChats >= 0 && limits.maxMessagesPerChat >= 0) {
      let skipMessages = false;
      if(typeof this.driver.count === 'function') {
        const totalMessages = await this.driver.count('messages');
        if(
          totalMessages === 0 ||
          (totalMessages <= limits.maxMessagesPerChat && totalMessages <= limits.maxMessageChats)
        ) {
          skipMessages = true;
        }
      }
      if(!skipMessages) {
        const messages = typeof this.driver.scanMessageMeta === 'function' ?
          await this.driver.scanMessageMeta() :
          await this.getAll('messages');
        if(messages.length) {
          const byPeer = new Map();
          for(const msg of messages) {
            let list = byPeer.get(msg.peer_id);
            if(!list) {
              list = [];
              byPeer.set(msg.peer_id, list);
            }
            list.push(msg);
          }

          const peerRecency = [];
          for(const [peerId, list] of byPeer.entries()) {
            let maxUpdated = 0;
            let maxDate = 0;
            for(const m of list) {
              if(m.updated_at > maxUpdated) maxUpdated = m.updated_at;
              if(m.date > maxDate) maxDate = m.date;
            }
            peerRecency.push({peerId, maxUpdated, maxDate, list});
          }

          peerRecency.sort((a, b) => (b.maxUpdated - a.maxUpdated) || (b.maxDate - a.maxDate));

          const keysToDelete = [];
          for(let i = 0; i < peerRecency.length; ++i) {
            const entry = peerRecency[i];
            if(i >= limits.maxMessageChats) {
              for(const m of entry.list) {
                keysToDelete.push(m.key);
              }
            } else if(entry.list.length > limits.maxMessagesPerChat) {
              entry.list.sort((a, b) => (b.date - a.date) || (Number(b.mid) - Number(a.mid)));
              for(let j = limits.maxMessagesPerChat; j < entry.list.length; ++j) {
                keysToDelete.push(entry.list[j].key);
              }
            }
          }

          if(keysToDelete.length) {
            await this.deleteMany('messages', keysToDelete);
            prunedMessages = keysToDelete.length;
          }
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
