import {
  computeSearchCountersFromMessages,
  executeLocalCacheMessageSearch,
  executeLocalCacheMessagesPage,
  extractSearchTokens,
  selectMessageKeysToPrune
} from '@/ugram/storage/localSearch';
import {validateRecordCodec} from '@/ugram/storage/recordCodec';
import {createIdbLocalCacheDriver as createIdbDriverImpl} from '@/ugram/storage/localCacheIdbDriver';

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

export function normalizeCacheRecord(table, record, now = Date.now(), codec) {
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
    const activeCodec = (
      record.thread_id === undefined ||
      record.media_kind === undefined ||
      !Array.isArray(record.search_tokens)
    ) ? validateRecordCodec(codec) : null;
    const threadId = record.thread_id !== undefined ? record.thread_id : activeCodec.extractMessageThreadId(record.payload);
    const mediaKind = record.media_kind !== undefined ?
      (record.media_kind || '') :
      (activeCodec.classifyMessageMediaKind(record.payload) || '');
    const searchTokens = Array.isArray(record.search_tokens) ?
      record.search_tokens :
      extractSearchTokens(record.payload, undefined, activeCodec);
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

export function createIdbLocalCacheDriver(options = {}) {
  return createIdbDriverImpl(options, {
    LOCAL_CACHE_DB_PREFIX,
    LOCAL_CACHE_SCHEMA_VERSION,
    LOCAL_CACHE_TABLES,
    LOCAL_CACHE_TABLE_SCHEMAS,
    assertValidTable,
    applyQueryFilterAndSort,
    sanitizeForStructuredClone
  });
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
    this.codec = validateRecordCodec(options.codec);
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
          toBackfill.push(normalizeCacheRecord('messages', row, row.updated_at, this.codec));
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
    const normalized = normalizeCacheRecord(table, record, undefined, this.codec);
    return this.driver.put(table, normalized);
  }

  async putMany(table, records) {
    if(!records || !records.length) {
      return;
    }
    const now = Date.now();
    const normalized = records.map((record) => normalizeCacheRecord(table, record, now, this.codec));
    return this.driver.putMany(table, normalized);
  }

  async writeBatch({
    peers = [],
    dialogs = [],
    messages = [],
    fullPeers = [],
    forumTopics = [],
    deletedDialogs = []
  } = {}) {
    const entries = [
      ['peers', peers],
      ['dialogs', dialogs],
      ['messages', messages],
      ['fullPeers', fullPeers],
      ['forumTopics', forumTopics]
    ];
    const hasPuts = entries.some(([, records]) => records && records.length);
    const hasDeletes = Boolean(deletedDialogs && deletedDialogs.length);
    if(!hasPuts && !hasDeletes) {
      return false;
    }

    if(typeof this.driver.writeBatch === 'function') {
      const now = Date.now();
      const puts = {};
      for(const [table, records] of entries) {
        if(records && records.length) {
          puts[table] = records.map((record) => normalizeCacheRecord(table, record, now, this.codec));
        }
      }
      const deletes = hasDeletes ? {dialogs: deletedDialogs} : {};
      await this.driver.writeBatch({puts, deletes});
      return true;
    }

    const ops = [];
    for(const [table, records] of entries) {
      if(records && records.length) {
        ops.push(this.putMany(table, records));
      }
    }
    if(hasDeletes) {
      ops.push(this.deleteMany('dialogs', deletedDialogs));
    }
    await Promise.all(ops);
    return true;
  }

  async get(table, key) {
    assertValidTable(table);
    return this.driver.get(table, String(key));
  }

  async getMany(table, keys) {
    assertValidTable(table);
    if(!keys || !keys.length) {
      return [];
    }
    const stringKeys = keys.map((key) => String(key));
    if(typeof this.driver.getMany === 'function') {
      const rows = await this.driver.getMany(table, stringKeys);
      return Array.isArray(rows) ? rows : [];
    }
    const rows = await Promise.all(stringKeys.map((key) => this.driver.get(table, key)));
    return rows.filter(Boolean);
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

  async queryCursor(table, options = {}) {
    assertValidTable(table);
    if(typeof this.driver.queryCursor === 'function') {
      return this.driver.queryCursor(table, options);
    }
    const rows = await this.getAll(table);
    return applyQueryFilterAndSort(rows, options);
  }

  async getPeerMessagesPage(options = {}) {
    if(typeof this.driver.getPeerMessagesPage === 'function') {
      await this.ensureSchemaVersion();
      return this.driver.getPeerMessagesPage(options);
    }
    const {peerId, threadId, offsetId = 0, limit = 50} = options;
    if(peerId === undefined || peerId === null || limit <= 0) {
      return [];
    }
    await this.ensureSchemaVersion();
    let rows = await this.query('messages', {
      where: {peer_id: String(peerId)},
      orderBy: ['date', 'mid'],
      direction: 'desc'
    });
    if(threadId) {
      rows = rows.filter((row) => String(row.thread_id) === String(threadId));
    }
    if(offsetId) {
      const numericOffset = Number(offsetId);
      rows = rows.filter((row) => Number(row.mid) < numericOffset);
    }
    return rows.slice(0, limit);
  }

  readCachedMessagesPage(options) {
    return executeLocalCacheMessagesPage(this, options);
  }

  searchCachedMessages(options) {
    return executeLocalCacheMessageSearch(this, options);
  }

  async getCachedSearchCounters({peerId, threadId, filters = []} = {}) {
    if(peerId === undefined || peerId === null) {
      return computeSearchCountersFromMessages([], filters, undefined, this.codec);
    }
    await this.ensureSchemaVersion();
    const rows = await this.query('messages', {where: {peer_id: String(peerId)}});
    const messages = rows.map((row) => row.payload).filter(Boolean);
    return computeSearchCountersFromMessages(messages, filters, {threadId}, this.codec);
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
    const peerKey = String(peerId);
    if(typeof this.driver.clearPeerMessages === 'function') {
      return (await this.driver.clearPeerMessages(peerKey)) || 0;
    }
    const rows = await this.query('messages', {where: {peer_id: peerKey}});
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
    if(typeof this.driver.deleteManyExisting === 'function') {
      return (await this.driver.deleteManyExisting('messages', keys)) || 0;
    }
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
          await this.driver.scanMessageMeta(limits) :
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
  if(instance) {
    if(options.codec && options.codec !== instance.codec) {
      throw new Error(`[LocalCacheDb] Conflicting codec for cache "${cacheKey}"`);
    }
    return instance;
  }
  instance = new LocalCacheDb(Object.assign({accountNumber, driverName}, options));
  dbInstances.set(cacheKey, instance);
  return instance;
}

export async function resetLocalCacheDbInstances() {
  const instances = Array.from(dbInstances.values());
  dbInstances.clear();
  await Promise.all(instances.map((instance) => instance.close().catch(() => {})));
}
