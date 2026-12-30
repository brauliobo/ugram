const MAX_MEMORY_ENTRIES = 200;
const MAX_IDB_ENTRIES = 500;
const IDB_NAME = 'ugram_doc_thumbs';
const IDB_VERSION = 1;
const IDB_STORE = 'thumbs';

const memoryCache = new Map();
const inFlightMap = new Map();
let dbPromise = null;

function openThumbDb() {
  if(dbPromise) {
    return dbPromise;
  }
  if(typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if(!db.objectStoreNames.contains(IDB_STORE)) {
          const store = db.createObjectStore(IDB_STORE, {keyPath: 'key'});
          store.createIndex('updatedAt', 'updatedAt', {unique: false});
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch(_err) {
      resolve(null);
    }
  });
  return dbPromise;
}

function pruneIdbIfNeeded(db) {
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const countReq = store.count();
    countReq.onsuccess = () => {
      const excess = countReq.result - MAX_IDB_ENTRIES;
      if(excess <= 0) {
        return;
      }
      const index = store.index('updatedAt');
      let deleted = 0;
      const cursorReq = index.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if(!cursor || deleted >= excess) {
          return;
        }
        cursor.delete();
        deleted++;
        cursor.continue();
      };
    };
  } catch(_err) {}
}

export function makeThumbCacheKey(docId, size) {
  return `${String(docId)}:${size}`;
}

export function getMemoryCachedThumb(key) {
  if(!memoryCache.has(key)) {
    return undefined;
  }
  const value = memoryCache.get(key);
  // Refresh LRU recency
  memoryCache.delete(key);
  memoryCache.set(key, value);
  return value;
}

export function setMemoryCachedThumb(key, dataUrl) {
  if(!key) {
    return;
  }
  if(memoryCache.has(key)) {
    memoryCache.delete(key);
  } else if(memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if(oldestKey !== undefined) {
      memoryCache.delete(oldestKey);
    }
  }
  memoryCache.set(key, dataUrl);
}

export async function getPersistentCachedThumb(key) {
  const db = await openThumbDb();
  if(!db) {
    return null;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        const record = req.result;
        resolve(record && typeof record.dataUrl === 'string' ? record.dataUrl : null);
      };
      req.onerror = () => resolve(null);
    } catch(_err) {
      resolve(null);
    }
  });
}

export async function setPersistentCachedThumb(key, dataUrl) {
  if(!key || !dataUrl) {
    return;
  }
  const db = await openThumbDb();
  if(!db) {
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({
        key,
        dataUrl,
        updatedAt: Date.now()
      });
      tx.oncomplete = () => {
        pruneIdbIfNeeded(db);
        resolve();
      };
      tx.onerror = () => resolve();
    } catch(_err) {
      resolve();
    }
  });
}

export function getInFlightThumb(key) {
  return inFlightMap.get(key);
}

export function setInFlightThumb(key, promise) {
  inFlightMap.set(key, promise);
}

export function deleteInFlightThumb(key) {
  inFlightMap.delete(key);
}

export function getMemoryCacheSize() {
  return memoryCache.size;
}

export function clearDocumentThumbnailCache() {
  memoryCache.clear();
  inFlightMap.clear();
}
