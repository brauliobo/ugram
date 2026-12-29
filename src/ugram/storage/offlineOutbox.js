import CacheStorageController from '@lib/files/cacheStorage';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';

export const OFFLINE_OUTBOX_DB_PREFIX = 'ugram-offline-outbox-v1';
export const OFFLINE_OUTBOX_SCHEMA_VERSION = 1;
export const OFFLINE_OUTBOX_STORE_NAME = 'ops';
export const OFFLINE_OUTBOX_CACHE_NAME = 'outboxFiles';

export const OFFLINE_SAFE_CONFIG_DEFAULTS = Object.freeze({
  message_length_max: 4096,
  forwarded_count_max: 100,
  edit_time_limit: 172800
});

export const MESSAGE_SEND_KINDS = new Set([
  'send_text',
  'send_other',
  'send_file',
  'forward_messages'
]);

const TRANSIENT_ERROR_TYPES = new Set([
  'NETWORK_ERROR',
  'TIMEOUT',
  'CONNECTION_CLOSED',
  'STORAGE_OFFLINE',
  'OFFLINE',
  'AUTH_KEY_UNREGISTERED_TEMPORARY'
]);

const TRANSIENT_ERROR_REGEX = /network|offline|timeout|failed to fetch|socket|disconnect|closed|econnreset|enotfound|etimedout/i;

const outboxInstances = new Map();
const memoryDbStores = new Map();
const memoryAttachmentStores = new Map();

export function isTransportOffline(apiManager, rootScope) {
  if(typeof apiManager?.isOffline === 'function') {
    return !!apiManager.isOffline();
  }
  if(typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const dcId = apiManager?.baseDcId || 2;
  const status = rootScope?.connectionStatus?.[`NET-${dcId}`]?.status;
  return status === ConnectionStatus.Closed || status === ConnectionStatus.TimedOut;
}

export function getOfflineSafeConfig(apiManager, appStateManager, rootScope) {
  if(apiManager?.config) {
    return apiManager.config;
  }
  if(!isTransportOffline(apiManager, rootScope) && typeof apiManager?.getConfig === 'function') {
    return apiManager.getConfig();
  }
  const cached = appStateManager?.state?.config;
  if(cached && typeof cached === 'object') {
    return Object.assign({}, OFFLINE_SAFE_CONFIG_DEFAULTS, cached);
  }
  return Object.assign({}, OFFLINE_SAFE_CONFIG_DEFAULTS);
}

export function getOfflineSafeAppConfig(apiManager, appStateManager, rootScope) {
  if(apiManager?.appConfig) {
    return apiManager.appConfig;
  }
  if(!isTransportOffline(apiManager, rootScope) && typeof apiManager?.getAppConfig === 'function') {
    return apiManager.getAppConfig();
  }
  const cached = appStateManager?.state?.appConfig;
  return cached && typeof cached === 'object' ? cached : {};
}

export function getOfflineSafeLimit(apiManager, appStateManager, rootScope, type, fallback) {
  if(!isTransportOffline(apiManager, rootScope) && typeof apiManager?.getLimit === 'function') {
    return apiManager.getLimit(type);
  }
  if(apiManager?.appConfig && typeof apiManager?.getLimit === 'function') {
    try {
      const value = apiManager.getLimit(type);
      if(!(value instanceof Promise) && value !== undefined) {
        return value;
      }
    } catch(_err) {
      // Fall back to safe default when offline
    }
  }
  return fallback;
}

export function isTransientNetworkError(error) {
  if(!error) {
    return false;
  }
  const type = typeof error.type === 'string' ? error.type : '';
  if(TRANSIENT_ERROR_TYPES.has(type) || type.startsWith('FLOOD_WAIT_')) {
    return true;
  }
  if(error.code === 0 || error.code === 408 || error.code === 429 || error.code === 502 || error.code === 503 || error.code === 504) {
    return true;
  }
  const msg = typeof error === 'string' ? error : (error.message || error.error_message || type);
  return typeof msg === 'string' && TRANSIENT_ERROR_REGEX.test(msg);
}

export function serializeOutboxError(error) {
  if(!error) {
    return undefined;
  }
  if(typeof error === 'string') {
    return {type: error, message: error};
  }
  return {
    type: error.type || error.name || 'UNKNOWN_ERROR',
    message: error.message || error.error_message || error.type || 'Unknown error',
    code: error.code
  };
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

export function sanitizeOutboxValue(value, seen = new WeakMap()) {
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
  if(typeof value.then === 'function') {
    return undefined;
  }
  if(isBinaryOrNativeCloneable(value)) {
    return value;
  }
  if(seen.has(value)) {
    return seen.get(value);
  }
  if(Array.isArray(value)) {
    const arr = [];
    seen.set(value, arr);
    for(let i = 0; i < value.length; ++i) {
      arr.push(sanitizeOutboxValue(value[i], seen));
    }
    return arr;
  }
  if(value instanceof Map) {
    const out = new Map();
    seen.set(value, out);
    for(const [k, v] of value.entries()) {
      const ck = sanitizeOutboxValue(k, seen);
      const cv = sanitizeOutboxValue(v, seen);
      if(ck !== undefined && cv !== undefined) {
        out.set(ck, cv);
      }
    }
    return out;
  }
  if(value instanceof Set) {
    const out = new Set();
    seen.set(value, out);
    for(const v of value.values()) {
      const cv = sanitizeOutboxValue(v, seen);
      if(cv !== undefined) {
        out.add(cv);
      }
    }
    return out;
  }
  const out = {};
  seen.set(value, out);
  for(const key of Object.keys(value)) {
    const v = value[key];
    if(typeof v === 'function' || typeof v === 'symbol' || (v && typeof v.then === 'function')) {
      continue;
    }
    out[key] = sanitizeOutboxValue(v, seen);
  }
  return out;
}

export class OutboxAttachmentStore {
  constructor(namespace = OFFLINE_OUTBOX_CACHE_NAME) {
    this.namespace = namespace;
    this.cacheStorage = CacheStorageController.canUseCacheStorage() ?
      new CacheStorageController(OFFLINE_OUTBOX_CACHE_NAME) :
      null;
    if(!memoryAttachmentStores.has(namespace)) {
      memoryAttachmentStores.set(namespace, new Map());
    }
    this.memoryMap = memoryAttachmentStores.get(namespace);
  }

  async save(key, blob) {
    this.memoryMap.set(key, blob);
    if(this.cacheStorage && this.cacheStorage.useStorage) {
      try {
        await this.cacheStorage.saveFile(key, blob);
      } catch(_err) {
        // Memory fallback remains populated if CacheStorage fails
      }
    }
    return key;
  }

  async get(key) {
    if(this.memoryMap.has(key)) {
      return this.memoryMap.get(key);
    }
    if(this.cacheStorage && this.cacheStorage.useStorage) {
      try {
        const blob = await this.cacheStorage.getFile(key, 'blob');
        if(blob) {
          this.memoryMap.set(key, blob);
          return blob;
        }
      } catch(_err) {
        return undefined;
      }
    }
    return undefined;
  }

  async delete(key) {
    this.memoryMap.delete(key);
    if(this.cacheStorage && this.cacheStorage.useStorage) {
      try {
        await this.cacheStorage.delete(key);
      } catch(_err) {
        // Ignore missing entries
      }
    }
  }

  async deleteMany(keys) {
    if(!Array.isArray(keys) || !keys.length) {
      return;
    }
    await Promise.all(keys.map((key) => this.delete(key)));
  }
}

class MemoryOutboxDriver {
  constructor(dbName) {
    this.dbName = dbName;
    if(!memoryDbStores.has(dbName)) {
      memoryDbStores.set(dbName, new Map());
    }
  }

  getMap() {
    let map = memoryDbStores.get(this.dbName);
    if(!map) {
      map = new Map();
      memoryDbStores.set(this.dbName, map);
    }
    return map;
  }

  async open() {}

  async getAll() {
    return Array.from(this.getMap().values()).map((item) => sanitizeOutboxValue(item));
  }

  async put(record) {
    this.getMap().set(record.id, sanitizeOutboxValue(record));
  }

  async delete(id) {
    this.getMap().delete(id);
  }

  async clear() {
    this.getMap().clear();
  }

  close() {}
}

class IdbOutboxDriver {
  constructor(dbName) {
    this.dbName = dbName;
    this.db = null;
    this.openPromise = null;
  }

  open() {
    if(this.db) {
      return Promise.resolve(this.db);
    }
    if(this.openPromise) {
      return this.openPromise;
    }
    this.openPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, OFFLINE_OUTBOX_SCHEMA_VERSION);
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if(!db.objectStoreNames.contains(OFFLINE_OUTBOX_STORE_NAME)) {
          const store = db.createObjectStore(OFFLINE_OUTBOX_STORE_NAME, {keyPath: 'id'});
          store.createIndex('by_seq', 'seq', {unique: false});
          store.createIndex('by_peer', 'peerId', {unique: false});
          store.createIndex('by_coalesce', 'coalesceKey', {unique: false});
          store.createIndex('by_status', 'status', {unique: false});
        }
      };
      request.onsuccess = () => {
        this.db = request.result;
        resolve(this.db);
      };
      request.onerror = () => {
        this.openPromise = null;
        reject(request.error || new Error('Failed to open offline outbox IndexedDB'));
      };
    });
    return this.openPromise;
  }

  async runTx(mode, fn) {
    const db = await this.open();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(OFFLINE_OUTBOX_STORE_NAME, mode);
      const store = tx.objectStore(OFFLINE_OUTBOX_STORE_NAME);
      let result;
      try {
        result = fn(store);
      } catch(err) {
        reject(err);
        return;
      }
      if(result && typeof result.onsuccess !== 'undefined') {
        result.onsuccess = () => resolve(result.result);
        result.onerror = () => reject(result.error);
      } else {
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Outbox transaction aborted'));
      }
    });
  }

  async getAll() {
    return await this.runTx('readonly', (store) => store.getAll());
  }

  async put(record) {
    return await this.runTx('readwrite', (store) => store.put(sanitizeOutboxValue(record)));
  }

  async delete(id) {
    return await this.runTx('readwrite', (store) => store.delete(id));
  }

  async clear() {
    return await this.runTx('readwrite', (store) => store.clear());
  }

  close() {
    if(this.db) {
      this.db.close();
      this.db = null;
      this.openPromise = null;
    }
  }
}

function createDriver(dbName, preferredDriver) {
  if(preferredDriver === 'memory' || typeof indexedDB === 'undefined') {
    return new MemoryOutboxDriver(dbName);
  }
  return new IdbOutboxDriver(dbName);
}

function cloneItem(item) {
  return item ? sanitizeOutboxValue(item) : null;
}

function compareOutboxItemsForFlush(a, b) {
  const aIsMsg = MESSAGE_SEND_KINDS.has(a.kind) ? 1 : 0;
  const bIsMsg = MESSAGE_SEND_KINDS.has(b.kind) ? 1 : 0;
  if(aIsMsg !== bIsMsg) {
    return aIsMsg - bIsMsg;
  }
  return a.seq - b.seq;
}

export class OfflineOutbox {
  constructor(options = {}) {
    this.accountNumber = options.accountNumber ?? 1;
    this.dbName = options.dbName || `${OFFLINE_OUTBOX_DB_PREFIX}-account-${this.accountNumber}`;
    this.rootScope = options.rootScope;
    this.preferredDriver = options.driver;
    this.driver = createDriver(this.dbName, options.driver);
    this.attachments = options.attachmentStore || new OutboxAttachmentStore(this.dbName);
    this.ops = new Map();
    this.nextSeq = 1;
    this.initialized = false;
    this.initPromise = null;
    this.flushPromise = null;
    this.flushRequested = false;
  }

  setRootScope(rootScope) {
    if(rootScope) {
      this.rootScope = rootScope;
    }
  }

  async init() {
    if(this.initialized) {
      return;
    }
    if(this.initPromise) {
      return await this.initPromise;
    }
    this.initPromise = (async() => {
      let records = [];
      try {
        await this.driver.open();
        records = (await this.driver.getAll()) || [];
      } catch(_err) {
        this.driver = new MemoryOutboxDriver(this.dbName);
        records = (await this.driver.getAll()) || [];
      }
      this.ops.clear();
      let maxSeq = 0;
      const toReset = [];
      for(const record of records) {
        if(!record || !record.id) {
          continue;
        }
        if(record.seq > maxSeq) {
          maxSeq = record.seq;
        }
        if(record.status === 'sending') {
          record.status = 'queued';
          record.updatedAt = Date.now();
          toReset.push(record);
        }
        this.ops.set(record.id, record);
      }
      this.nextSeq = maxSeq + 1;
      for(const record of toReset) {
        await this.driver.put(record);
      }
      this.initialized = true;
      if(this.ops.size) {
        this.emitUpdate();
      }
    })();
    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  getState() {
    const items = this.list();
    let failedCount = 0;
    let count = 0;
    for(const item of items) {
      if(item.status === 'failed') {
        ++failedCount;
      } else {
        ++count;
      }
    }
    return {
      count,
      failedCount,
      items
    };
  }

  emitUpdate() {
    if(this.rootScope && typeof this.rootScope.dispatchEvent === 'function') {
      this.rootScope.dispatchEvent('ugram_outbox_updated', this.getState());
    }
  }

  list(filter = {}) {
    const items = [];
    for(const item of this.ops.values()) {
      if(filter.peerId !== undefined && String(item.peerId) !== String(filter.peerId)) {
        continue;
      }
      if(filter.kind !== undefined && item.kind !== filter.kind) {
        continue;
      }
      if(filter.status !== undefined && item.status !== filter.status) {
        continue;
      }
      if(Array.isArray(filter.statuses) && !filter.statuses.includes(item.status)) {
        continue;
      }
      if(filter.coalesceKey !== undefined && item.coalesceKey !== filter.coalesceKey) {
        continue;
      }
      items.push(cloneItem(item));
    }
    items.sort((a, b) => a.seq - b.seq);
    return items;
  }

  getPendingCount() {
    let count = 0;
    for(const item of this.ops.values()) {
      if(item.status === 'queued' || item.status === 'sending') {
        ++count;
      }
    }
    return count;
  }

  getById(id) {
    return cloneItem(this.ops.get(id));
  }

  findPendingSend(peerId, tempMid) {
    if(tempMid === undefined || tempMid === null) {
      return null;
    }
    const peerKey = String(peerId);
    for(const item of this.ops.values()) {
      if(item.status === 'sending' || !MESSAGE_SEND_KINDS.has(item.kind)) {
        continue;
      }
      if(String(item.peerId) !== peerKey) {
        continue;
      }
      if(item.tempMid === tempMid) {
        return item;
      }
      if(Array.isArray(item.payload?.tempMids) && item.payload.tempMids.includes(tempMid)) {
        return item;
      }
    }
    return null;
  }

  findByRandomId(randomId) {
    if(randomId === undefined || randomId === null) {
      return null;
    }
    const key = String(randomId);
    for(const item of this.ops.values()) {
      if(item.randomId !== undefined && String(item.randomId) === key) {
        return item;
      }
      if(Array.isArray(item.payload?.randomIds) && item.payload.randomIds.some((id) => String(id) === key)) {
        return item;
      }
    }
    return null;
  }

  findByCoalesceKey(coalesceKey) {
    if(!coalesceKey) {
      return null;
    }
    for(const item of this.ops.values()) {
      if(item.coalesceKey === coalesceKey && item.status !== 'sending') {
        return item;
      }
    }
    return null;
  }

  async enqueue(op) {
    await this.init();
    const now = Date.now();
    const cleanPayload = sanitizeOutboxValue(op.payload || {});
    const coalesceKey = op.coalesceKey || undefined;

    if(coalesceKey) {
      const existing = this.findByCoalesceKey(coalesceKey);
      if(existing) {
        if(op.kind === 'read_history') {
          const prevMax = Number(existing.payload?.maxId) || 0;
          const nextMax = Number(cleanPayload?.maxId) || 0;
          existing.payload = Object.assign({}, existing.payload, cleanPayload, {
            maxId: Math.max(prevMax, nextMax)
          });
        } else if(op.kind === 'edit_message') {
          const originalMessage = existing.payload?.originalMessage ?? cleanPayload?.originalMessage;
          existing.payload = Object.assign({}, cleanPayload, {originalMessage});
        } else {
          existing.payload = cleanPayload;
        }
        if(op.threadId !== undefined) {
          existing.threadId = op.threadId;
        }
        if(Array.isArray(op.attachmentKeys)) {
          existing.attachmentKeys = [...op.attachmentKeys];
        }
        existing.status = 'queued';
        existing.error = undefined;
        existing.updatedAt = now;
        await this.driver.put(existing);
        this.emitUpdate();
        return cloneItem(existing);
      }
    }

    const seq = this.nextSeq++;
    const record = {
      id: op.id || `outbox_${seq}_${now}_${Math.random().toString(36).slice(2, 8)}`,
      seq,
      kind: op.kind,
      coalesceKey,
      peerId: op.peerId,
      threadId: op.threadId,
      randomId: op.randomId,
      tempMid: op.tempMid,
      payload: cleanPayload,
      attachmentKeys: Array.isArray(op.attachmentKeys) ? [...op.attachmentKeys] : [],
      status: 'queued',
      retries: 0,
      createdAt: now,
      updatedAt: now,
      error: undefined
    };
    this.ops.set(record.id, record);
    await this.driver.put(record);
    this.emitUpdate();
    return cloneItem(record);
  }

  async patchPendingSend(peerId, tempMid, patch) {
    await this.init();
    const item = this.findPendingSend(peerId, tempMid);
    if(!item) {
      return null;
    }
    const cleanPatch = sanitizeOutboxValue(patch || {});
    const nextPayload = Object.assign({}, item.payload, cleanPatch);
    if(nextPayload.messageSnapshot && typeof nextPayload.messageSnapshot === 'object') {
      const snapshot = Object.assign({}, nextPayload.messageSnapshot);
      if(cleanPatch.text !== undefined) {
        snapshot.message = cleanPatch.text;
      } else if(cleanPatch.caption !== undefined) {
        snapshot.message = cleanPatch.caption;
      }
      if(cleanPatch.entities !== undefined) {
        snapshot.entities = cleanPatch.entities;
      }
      if(cleanPatch.invertMedia !== undefined) {
        snapshot.pFlags = Object.assign({}, snapshot.pFlags);
        if(cleanPatch.invertMedia) {
          snapshot.pFlags.invert_media = true;
        } else {
          delete snapshot.pFlags.invert_media;
        }
      }
      if(cleanPatch.noWebPage && snapshot.media?._ === 'messageMediaWebPage') {
        delete snapshot.media;
      }
      nextPayload.messageSnapshot = snapshot;
    }
    item.payload = nextPayload;
    item.updatedAt = Date.now();
    await this.driver.put(item);
    this.emitUpdate();
    return cloneItem(item);
  }

  async cancelPendingSend(peerId, tempMid) {
    await this.init();
    const item = this.findPendingSend(peerId, tempMid);
    if(!item) {
      return null;
    }
    if(item.kind === 'forward_messages' && Array.isArray(item.payload?.tempMids) && item.payload.tempMids.length > 1) {
      const idx = item.payload.tempMids.indexOf(tempMid);
      if(idx !== -1) {
        item.payload.tempMids.splice(idx, 1);
        if(Array.isArray(item.payload.randomIds)) {
          item.payload.randomIds.splice(idx, 1);
        }
        if(Array.isArray(item.payload.mids)) {
          item.payload.mids.splice(idx, 1);
        }
        if(Array.isArray(item.payload.messageSnapshots)) {
          item.payload.messageSnapshots.splice(idx, 1);
        }
        item.tempMid = item.payload.tempMids[0];
        item.randomId = item.payload.randomIds?.[0];
        item.updatedAt = Date.now();
        await this.driver.put(item);
        this.emitUpdate();
        return cloneItem(item);
      }
    }
    return await this.remove(item.id);
  }

  async remove(id) {
    await this.init();
    const item = this.ops.get(id);
    if(!item) {
      return null;
    }
    this.ops.delete(id);
    await this.driver.delete(id);
    if(item.attachmentKeys && item.attachmentKeys.length) {
      await this.attachments.deleteMany(item.attachmentKeys);
    }
    this.emitUpdate();
    return cloneItem(item);
  }

  async markFailed(id, error) {
    await this.init();
    const item = this.ops.get(id);
    if(!item) {
      return null;
    }
    item.status = 'failed';
    item.retries = (item.retries || 0) + 1;
    item.error = serializeOutboxError(error);
    item.updatedAt = Date.now();
    await this.driver.put(item);
    this.emitUpdate();
    return cloneItem(item);
  }

  async retryFailed(id) {
    await this.init();
    const updated = [];
    const now = Date.now();
    const targets = id ? [this.ops.get(id)].filter(Boolean) : Array.from(this.ops.values());
    for(const item of targets) {
      if(item.status !== 'failed') {
        continue;
      }
      item.status = 'queued';
      item.error = undefined;
      item.updatedAt = now;
      await this.driver.put(item);
      updated.push(cloneItem(item));
    }
    if(updated.length) {
      this.emitUpdate();
    }
    return updated;
  }

  async flush(executor, options = {}) {
    await this.init();
    if(typeof executor !== 'function') {
      return {succeeded: 0, failed: 0, remaining: this.getPendingCount()};
    }
    if(this.flushPromise) {
      this.flushRequested = true;
      return await this.flushPromise;
    }

    const shouldContinue = options.shouldContinue || (() => true);
    const onPermanentError = options.onPermanentError;

    const run = async() => {
      let succeeded = 0;
      let failed = 0;

      for(;;) {
        this.flushRequested = false;
        if(!shouldContinue()) {
          break;
        }
        const queued = this.list({status: 'queued'});
        if(!queued.length) {
          break;
        }

        const lanes = new Map();
        for(const item of queued) {
          const laneKey = String(item.peerId ?? '__global__');
          if(!lanes.has(laneKey)) {
            lanes.set(laneKey, []);
          }
          lanes.get(laneKey).push(item);
        }

        await Promise.all(Array.from(lanes.values()).map(async(laneItems) => {
          laneItems.sort(compareOutboxItemsForFlush);
          for(const snapshot of laneItems) {
            if(!shouldContinue()) {
              break;
            }
            const live = this.ops.get(snapshot.id);
            if(!live || live.status !== 'queued') {
              continue;
            }
            live.status = 'sending';
            live.updatedAt = Date.now();
            await this.driver.put(live);
            this.emitUpdate();

            try {
              await executor(cloneItem(live));
              await this.remove(live.id);
              ++succeeded;
            } catch(err) {
              if(isTransientNetworkError(err) || !shouldContinue()) {
                const stillThere = this.ops.get(live.id);
                if(stillThere) {
                  stillThere.status = 'queued';
                  stillThere.updatedAt = Date.now();
                  await this.driver.put(stillThere);
                  this.emitUpdate();
                }
                break;
              }
              await this.markFailed(live.id, err);
              ++failed;
              if(typeof onPermanentError === 'function') {
                try {
                  await onPermanentError(cloneItem(this.ops.get(live.id) || live), err);
                } catch(_hookErr) {
                  // Do not abort flush loop on hook failure
                }
              }
            }
          }
        }));

        if(!this.flushRequested) {
          break;
        }
      }

      return {
        succeeded,
        failed,
        remaining: this.getPendingCount()
      };
    };

    this.flushPromise = run().finally(() => {
      this.flushPromise = null;
    });
    return await this.flushPromise;
  }

  async clearAll() {
    await this.init();
    const allAttachmentKeys = [];
    for(const item of this.ops.values()) {
      if(item.attachmentKeys && item.attachmentKeys.length) {
        allAttachmentKeys.push(...item.attachmentKeys);
      }
    }
    this.ops.clear();
    await this.driver.clear();
    await this.attachments.deleteMany(allAttachmentKeys);
    this.emitUpdate();
  }

  close() {
    this.driver.close();
  }
}

export function getOfflineOutbox(accountNumber = 1, options = {}) {
  const key = String(accountNumber ?? 1);
  let instance = outboxInstances.get(key);
  if(!instance) {
    instance = new OfflineOutbox(Object.assign({}, options, {accountNumber: accountNumber ?? 1}));
    outboxInstances.set(key, instance);
  } else if(options.rootScope) {
    instance.setRootScope(options.rootScope);
  }
  return instance;
}

export function resetOfflineOutboxInstances({clearMemory = true} = {}) {
  for(const instance of outboxInstances.values()) {
    instance.close();
  }
  outboxInstances.clear();
  if(clearMemory) {
    memoryDbStores.clear();
    memoryAttachmentStores.clear();
  }
}
