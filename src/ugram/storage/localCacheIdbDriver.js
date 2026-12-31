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

function parseMidFromMessageKey(key) {
  if(typeof key !== 'string') {
    return key;
  }
  const colonIdx = key.lastIndexOf(':');
  if(colonIdx === -1) {
    return key;
  }
  const rawMid = key.slice(colonIdx + 1);
  const numMid = Number(rawMid);
  return rawMid !== '' && !Number.isNaN(numMid) ? numMid : rawMid;
}

function normalizeProtectedPeerSet(rawProtected) {
  if(!rawProtected) {
    return null;
  }
  const set = new Set();
  for(const peerId of rawProtected) {
    if(peerId !== undefined && peerId !== null) {
      set.add(String(peerId));
    }
  }
  return set.size ? set : null;
}

/**
 * Default IndexedDB driver. Uses structured clone natively so Uint8Array and
 * other binary fields are preserved without JSON serialization overhead.
 */
export function createIdbLocalCacheDriver(options = {}, deps = {}) {
  const {
    LOCAL_CACHE_DB_PREFIX,
    LOCAL_CACHE_SCHEMA_VERSION,
    LOCAL_CACHE_TABLES,
    LOCAL_CACHE_TABLE_SCHEMAS,
    assertValidTable,
    applyQueryFilterAndSort,
    sanitizeForStructuredClone
  } = deps;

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

  const openWriteTransaction = (db, stores) => {
    try {
      return db.transaction(stores, 'readwrite', {durability: 'relaxed'});
    } catch(_err) {
      return db.transaction(stores, 'readwrite');
    }
  };

  return {
    name: 'idb',
    dbName,

    async put(table, record) {
      assertValidTable(table);
      const db = await open();
      const tx = openWriteTransaction(db, table);
      putWithCloneFallback(tx.objectStore(table), record);
      await idbTransactionComplete(tx);
    },

    async putMany(table, records) {
      assertValidTable(table);
      if(!records || !records.length) {
        return;
      }
      const db = await open();
      const tx = openWriteTransaction(db, table);
      const store = tx.objectStore(table);
      for(let i = 0; i < records.length; ++i) {
        putWithCloneFallback(store, records[i]);
      }
      await idbTransactionComplete(tx);
    },

    async writeBatch({puts = {}, deletes = {}} = {}) {
      const storeSet = new Set();
      for(const [table, records] of Object.entries(puts)) {
        if(records && records.length) {
          assertValidTable(table);
          storeSet.add(table);
        }
      }
      for(const [table, keys] of Object.entries(deletes)) {
        if(keys && keys.length) {
          assertValidTable(table);
          storeSet.add(table);
        }
      }
      if(!storeSet.size) {
        return;
      }
      const db = await open();
      const tx = openWriteTransaction(db, Array.from(storeSet));
      for(const [table, records] of Object.entries(puts)) {
        if(!records || !records.length) {
          continue;
        }
        const store = tx.objectStore(table);
        for(let i = 0; i < records.length; ++i) {
          putWithCloneFallback(store, records[i]);
        }
      }
      for(const [table, keys] of Object.entries(deletes)) {
        if(!keys || !keys.length) {
          continue;
        }
        const store = tx.objectStore(table);
        for(let i = 0; i < keys.length; ++i) {
          store.delete(String(keys[i]));
        }
      }
      await idbTransactionComplete(tx);
    },

    async get(table, key) {
      assertValidTable(table);
      const db = await open();
      const tx = db.transaction(table, 'readonly');
      return await idbRequestToPromise(tx.objectStore(table).get(String(key)));
    },

    async getMany(table, keys) {
      assertValidTable(table);
      if(!keys || !keys.length) {
        return [];
      }
      const db = await open();
      const tx = db.transaction(table, 'readonly');
      const store = tx.objectStore(table);
      const results = new Array(keys.length);
      await Promise.all(keys.map((key, idx) =>
        idbRequestToPromise(store.get(String(key))).then((val) => {
          results[idx] = val;
        })
      ));
      return results.filter(Boolean);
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
        const tx = openWriteTransaction(db, table);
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
      const delTx = openWriteTransaction(db, table);
      const delStore = delTx.objectStore(table);
      for(let i = 0; i < keysToRemove.length; ++i) {
        delStore.delete(keysToRemove[i]);
      }
      await idbTransactionComplete(delTx);
      return keysToRemove.length;
    },

    async scanMessageMeta(limits) {
      const db = await open();
      const tx = db.transaction('messages', 'readonly');
      const store = tx.objectStore('messages');

      if(!store.indexNames.contains('by_peer_date')) {
        const rows = [];
        await idbIterateCursor(store.openCursor(), (cursor) => {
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
      }

      // Key-only cursor walk on by_peer_date avoids deserializing message payloads and search_tokens
      const protectedSet = limits ? normalizeProtectedPeerSet(limits.protectedPeerIds) : null;
      const rows = [];
      const peerCounts = new Map();
      let maxPeerCount = 0;
      let unprotectedTotal = 0;

      await idbIterateCursor(store.index('by_peer_date').openKeyCursor(), (cursor) => {
        const compositeKey = cursor.key;
        const peerId = String(compositeKey[0]);
        const date = compositeKey[1] || 0;
        const key = cursor.primaryKey;
        if(!protectedSet || !protectedSet.has(peerId)) {
          const nextCount = (peerCounts.get(peerId) || 0) + 1;
          peerCounts.set(peerId, nextCount);
          if(nextCount > maxPeerCount) {
            maxPeerCount = nextCount;
          }
          ++unprotectedTotal;
        }
        rows.push({
          key,
          peer_id: peerId,
          mid: parseMidFromMessageKey(key),
          date,
          updated_at: 0
        });
      });

      let needsUpdatedAt = !limits;
      if(limits) {
        const exceedsChats = limits.maxMessageChats >= 0 && peerCounts.size > limits.maxMessageChats;
        const exceedsPerChat = limits.maxMessagesPerChat >= 0 && maxPeerCount > limits.maxMessagesPerChat;
        const exceedsTotal = limits.maxTotalMessages >= 0 && unprotectedTotal > limits.maxTotalMessages;
        if(!exceedsChats && !exceedsPerChat && !exceedsTotal) {
          return [];
        }
        needsUpdatedAt = exceedsChats || exceedsTotal;
      }

      if(needsUpdatedAt && rows.length) {
        const updatedTx = db.transaction('messages', 'readonly');
        const updatedStore = updatedTx.objectStore('messages');
        if(updatedStore.indexNames.contains('by_updated_at')) {
          const updatedAtByKey = new Map();
          await idbIterateCursor(updatedStore.index('by_updated_at').openKeyCursor(), (cursor) => {
            updatedAtByKey.set(cursor.primaryKey, cursor.key || 0);
          });
          for(let i = 0; i < rows.length; ++i) {
            rows[i].updated_at = updatedAtByKey.get(rows[i].key) || 0;
          }
        }
      }

      return rows;
    },

    async delete(table, key) {
      assertValidTable(table);
      const db = await open();
      const tx = openWriteTransaction(db, table);
      tx.objectStore(table).delete(String(key));
      await idbTransactionComplete(tx);
    },

    async deleteMany(table, keys) {
      assertValidTable(table);
      if(!keys || !keys.length) {
        return;
      }
      const db = await open();
      const tx = openWriteTransaction(db, table);
      const store = tx.objectStore(table);
      for(let i = 0; i < keys.length; ++i) {
        store.delete(String(keys[i]));
      }
      await idbTransactionComplete(tx);
    },

    async deleteManyExisting(table, keys) {
      assertValidTable(table);
      if(!keys || !keys.length) {
        return 0;
      }
      const db = await open();
      const tx = openWriteTransaction(db, table);
      const store = tx.objectStore(table);
      const hasGetKey = typeof store.getKey === 'function';
      let deleted = 0;
      for(let i = 0; i < keys.length; ++i) {
        const key = String(keys[i]);
        const req = hasGetKey ? store.getKey(key) : store.count(key);
        req.onsuccess = () => {
          const exists = hasGetKey ? req.result !== undefined : req.result > 0;
          if(exists) {
            ++deleted;
            store.delete(key);
          }
        };
      }
      await idbTransactionComplete(tx);
      return deleted;
    },

    async clearPeerMessages(peerId) {
      const db = await open();
      const tx = db.transaction('messages', 'readwrite');
      const store = tx.objectStore('messages');
      const peerKey = String(peerId);
      let deleted = 0;
      await idbIterateCursor(store.index('by_peer_id').openKeyCursor(peerKey), (cursor) => {
        store.delete(cursor.primaryKey);
        ++deleted;
      });
      await idbTransactionComplete(tx);
      return deleted;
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

    async queryCursor(table, {indexName, range = null, direction = 'prev', limit, offset = 0, filter} = {}) {
      assertValidTable(table);
      if(typeof limit === 'number' && limit <= 0) {
        return [];
      }
      const db = await open();
      const tx = db.transaction(table, 'readonly');
      const store = tx.objectStore(table);
      const target = indexName ? store.index(indexName) : store;
      const rows = [];
      let skipped = 0;
      await idbIterateCursor(target.openCursor(range, direction), (cursor) => {
        const val = cursor.value;
        if(filter && !filter(val, cursor)) {
          return;
        }
        if(offset > 0 && skipped < offset) {
          ++skipped;
          return;
        }
        rows.push(val);
        if(typeof limit === 'number' && rows.length >= limit) {
          return false;
        }
      });
      return rows;
    },

    async getPeerMessagesPage({peerId, threadId, offsetId = 0, limit = 50} = {}) {
      if(peerId === undefined || peerId === null || limit <= 0) {
        return [];
      }
      const db = await open();
      const tx = db.transaction('messages', 'readonly');
      const store = tx.objectStore('messages');
      const peerKey = String(peerId);
      const numericOffset = offsetId ? Number(offsetId) : 0;
      const rawThread = threadId !== undefined && threadId !== null && threadId !== 0 ? threadId : 0;
      const normalizedThread = rawThread ? (Number.isNaN(Number(rawThread)) ? rawThread : Number(rawThread)) : 0;

      const canUseRange = typeof IDBKeyRange !== 'undefined';
      let indexName = null;
      let range = null;
      if(canUseRange && normalizedThread && store.indexNames.contains('by_peer_thread_date')) {
        indexName = 'by_peer_thread_date';
        range = IDBKeyRange.bound(
          [peerKey, normalizedThread, -Infinity],
          [peerKey, normalizedThread, Infinity]
        );
      } else if(canUseRange && !normalizedThread && store.indexNames.contains('by_peer_date')) {
        indexName = 'by_peer_date';
        range = IDBKeyRange.bound([peerKey, -Infinity], [peerKey, Infinity]);
      }

      if(!indexName) {
        const rows = (await idbRequestToPromise(store.index('by_peer_id').getAll(peerKey))) || [];
        const filtered = rows.filter((row) => {
          if(normalizedThread && String(row.thread_id) !== String(normalizedThread)) {
            return false;
          }
          if(numericOffset && !(Number(row.mid) < numericOffset)) {
            return false;
          }
          return true;
        });
        filtered.sort((a, b) => ((b.date || 0) - (a.date || 0)) || (Number(b.mid) - Number(a.mid)));
        return filtered.slice(0, limit);
      }

      const collected = [];
      let boundaryDate = null;
      await idbIterateCursor(store.index(indexName).openCursor(range, 'prev'), (cursor) => {
        const val = cursor.value;
        if(!val) {
          return;
        }
        const date = val.date || 0;
        if(boundaryDate !== null && date !== boundaryDate) {
          return false;
        }
        if(numericOffset && !(Number(val.mid) < numericOffset)) {
          return;
        }
        collected.push(val);
        if(collected.length >= limit && boundaryDate === null) {
          boundaryDate = date;
        }
      });

      collected.sort((a, b) => ((b.date || 0) - (a.date || 0)) || (Number(b.mid) - Number(a.mid)));
      return collected.slice(0, limit);
    },

    async query(table, queryOptions = {}) {
      assertValidTable(table);
      const db = await open();
      const tx = db.transaction(table, 'readonly');
      const store = tx.objectStore(table);
      const where = queryOptions?.where;
      const whereKeys = where && typeof where === 'object' ? Object.keys(where) : [];
      const orderBy = queryOptions?.orderBy;
      const direction = queryOptions?.direction === 'asc' ? 'asc' : 'desc';
      const limit = queryOptions?.limit;
      const offset = queryOptions?.offset || 0;

      // Fast-path indexed cursor for dialogs ordered by index_key
      const isSingleIndexKeySort = orderBy === 'index_key' ||
        (Array.isArray(orderBy) && orderBy.length === 1 && orderBy[0] === 'index_key');
      if(
        table === 'dialogs' &&
        !whereKeys.length &&
        isSingleIndexKeySort &&
        store.indexNames.contains('by_index_key')
      ) {
        if(typeof limit === 'number' && limit <= 0) {
          return [];
        }
        const rows = [];
        let skipped = 0;
        const cursorDir = direction === 'asc' ? 'next' : 'prev';
        await idbIterateCursor(store.index('by_index_key').openCursor(null, cursorDir), (cursor) => {
          if(offset > 0 && skipped < offset) {
            ++skipped;
            return;
          }
          rows.push(cursor.value);
          if(typeof limit === 'number' && rows.length >= limit) {
            return false;
          }
        });
        return rows;
      }

      let rows;
      // Fast-path indexed lookups for common equality filters
      if(table === 'messages' && whereKeys.length === 1 && typeof where.peer_id === 'string') {
        rows = await idbRequestToPromise(store.index('by_peer_id').getAll(where.peer_id));
      } else if(table === 'forumTopics' && whereKeys.length === 1 && typeof where.peer_id === 'string') {
        rows = await idbRequestToPromise(store.index('by_peer_id').getAll(where.peer_id));
      } else if(table === 'dialogs' && whereKeys.length === 1 && typeof where.folder_id === 'number') {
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
      const index = store.index('by_token');
      if(typeof IDBKeyRange !== 'undefined' && typeof token === 'string' && token.length) {
        const range = IDBKeyRange.bound(token, `${token}\uffff`);
        const rows = (await idbRequestToPromise(index.getAll(range))) || [];
        if(rows.length <= 1) {
          return rows;
        }
        const seen = new Set();
        const unique = [];
        for(let i = 0; i < rows.length; ++i) {
          const row = rows[i];
          if(row && !seen.has(row.key)) {
            seen.add(row.key);
            unique.push(row);
          }
        }
        return unique;
      }
      return (await idbRequestToPromise(index.getAll(token))) || [];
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
