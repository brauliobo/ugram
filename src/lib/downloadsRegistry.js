import LruCache from '@helpers/lruCache';

export const DOWNLOAD_STATUS = Object.freeze({
  DOWNLOADING: 'downloading',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELED: 'canceled'
});

const DEFAULT_MAX_DOWNLOADS = 200;

function isCanceledError(error) {
  if(!error) {
    return false;
  }
  if(typeof error === 'string') {
    return error === 'DOWNLOAD_CANCELED';
  }
  return error.type === 'DOWNLOAD_CANCELED' || error.message === 'DOWNLOAD_CANCELED';
}

function normalizeErrorMessage(error) {
  if(!error) {
    return 'Download failed';
  }
  if(typeof error === 'string') {
    return error;
  }
  return error.message || error.type || 'Download failed';
}

function clampProgress(loaded, size) {
  if(!Number.isFinite(size) || size <= 0) {
    return 0;
  }
  if(!Number.isFinite(loaded) || loaded <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, loaded / size));
}

function normalizeFilePath(value) {
  if(typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function toPublicEntry(entry) {
  return {
    id: entry.id,
    fileName: entry.fileName,
    displayName: entry.displayName,
    filePath: entry.filePath || null,
    mimeType: entry.mimeType,
    type: entry.type,
    size: entry.size,
    loaded: entry.loaded,
    progress: entry.progress,
    status: entry.status,
    error: entry.error,
    peerId: entry.peerId,
    mid: entry.mid,
    timestamp: entry.timestamp,
    updatedAt: entry.updatedAt,
    canCancel: entry.status === DOWNLOAD_STATUS.DOWNLOADING && typeof entry.cancel === 'function',
    canRetry: (entry.status === DOWNLOAD_STATUS.FAILED || entry.status === DOWNLOAD_STATUS.CANCELED) && typeof entry.retry === 'function'
  };
}

export function createDownloadsRegistry({maxSize = DEFAULT_MAX_DOWNLOADS} = {}) {
  const cache = new LruCache({
    maxSize,
    isPinned: (_key, entry) => entry.status === DOWNLOAD_STATUS.DOWNLOADING
  });
  const fileNameIndex = new Map();
  const listeners = new Set();
  let cachedSnapshot = null;

  function invalidate() {
    cachedSnapshot = null;
  }

  function emit() {
    invalidate();
    const snapshot = getSnapshot();
    for(const listener of listeners) {
      listener(snapshot);
    }
  }

  function resolveEntry(idOrFileName) {
    if(!idOrFileName) {
      return undefined;
    }
    const direct = cache.peek(idOrFileName);
    if(direct) {
      return direct;
    }
    const mappedId = fileNameIndex.get(idOrFileName);
    return mappedId ? cache.peek(mappedId) : undefined;
  }

  function pruneFileNameIndex() {
    for(const [fileName, id] of fileNameIndex) {
      if(!cache.has(id)) {
        fileNameIndex.delete(fileName);
      }
    }
  }

  function start(record) {
    if(!record || (!record.id && !record.fileName)) {
      return null;
    }
    const now = Date.now();
    const fileName = record.fileName || record.id;
    const id = record.id || fileName;
    const existing = cache.peek(id);
    const size = Number.isFinite(record.size) && record.size >= 0 ? record.size : (existing?.size || 0);
    const loaded = Number.isFinite(record.loaded) && record.loaded >= 0 ? record.loaded : 0;

    const entry = {
      id,
      fileName,
      displayName: record.displayName || existing?.displayName || fileName,
      filePath: normalizeFilePath(record.filePath) ?? existing?.filePath ?? null,
      mimeType: record.mimeType || existing?.mimeType || '',
      type: record.type || existing?.type || 'blob',
      size,
      loaded,
      progress: clampProgress(loaded, size),
      status: DOWNLOAD_STATUS.DOWNLOADING,
      error: null,
      peerId: record.peerId !== undefined ? record.peerId : existing?.peerId,
      mid: record.mid !== undefined ? record.mid : existing?.mid,
      timestamp: record.timestamp || existing?.timestamp || now,
      updatedAt: now,
      cancel: typeof record.cancel === 'function' ? record.cancel : existing?.cancel,
      retry: typeof record.retry === 'function' ? record.retry : existing?.retry
    };

    cache.set(id, entry);
    fileNameIndex.set(fileName, id);
    pruneFileNameIndex();
    emit();
    return toPublicEntry(entry);
  }

  function updateProgress(idOrFileName, details = {}) {
    const entry = resolveEntry(idOrFileName);
    if(!entry || entry.status !== DOWNLOAD_STATUS.DOWNLOADING) {
      return false;
    }
    const nextSize = Number.isFinite(details.total) && details.total > 0 ? details.total : entry.size;
    const rawLoaded = Number.isFinite(details.done) ? details.done : (Number.isFinite(details.offset) ? details.offset : entry.loaded);
    const nextLoaded = Math.max(0, nextSize > 0 ? Math.min(rawLoaded, nextSize) : rawLoaded);
    const nextProgress = clampProgress(nextLoaded, nextSize);

    const nextFilePath = normalizeFilePath(details.filePath);
    const filePathChanged = Boolean(nextFilePath && nextFilePath !== entry.filePath);

    if(entry.loaded === nextLoaded && entry.size === nextSize && entry.progress === nextProgress && !filePathChanged) {
      return false;
    }

    entry.size = nextSize;
    entry.loaded = nextLoaded;
    entry.progress = nextProgress;
    if(nextFilePath) {
      entry.filePath = nextFilePath;
    }
    entry.updatedAt = Date.now();
    emit();
    return true;
  }

  function complete(idOrFileName, patch = {}) {
    const entry = resolveEntry(idOrFileName);
    if(!entry) {
      return false;
    }
    const finalSize = Number.isFinite(patch.size) && patch.size > 0 ? patch.size : (entry.size || entry.loaded);
    const nextFilePath = normalizeFilePath(patch.filePath);
    entry.size = finalSize;
    entry.loaded = finalSize;
    entry.progress = 1;
    entry.status = DOWNLOAD_STATUS.COMPLETED;
    entry.error = null;
    entry.cancel = undefined;
    entry.updatedAt = Date.now();
    if(patch.displayName) {
      entry.displayName = patch.displayName;
    }
    if(nextFilePath) {
      entry.filePath = nextFilePath;
    }
    emit();
    return true;
  }

  function findEntryByDisplayName(displayName) {
    if(typeof displayName !== 'string' || !displayName.trim()) {
      return undefined;
    }
    const target = displayName.trim().toLowerCase();
    let bestMatch;
    for(const entry of cache.values()) {
      if((entry.displayName || '').trim().toLowerCase() !== target) {
        continue;
      }
      if(!bestMatch || entry.updatedAt >= bestMatch.updatedAt) {
        bestMatch = entry;
      }
    }
    return bestMatch;
  }

  function setFilePath(idOrName, filePath) {
    const normalized = normalizeFilePath(filePath);
    if(!normalized) {
      return false;
    }
    const entry = resolveEntry(idOrName) || findEntryByDisplayName(idOrName);
    if(!entry) {
      return false;
    }
    if(entry.filePath === normalized) {
      return true;
    }
    entry.filePath = normalized;
    entry.updatedAt = Date.now();
    emit();
    return true;
  }

  function syncNativeDownload(payload) {
    if(!payload || typeof payload !== 'object') {
      return null;
    }
    const filePath = normalizeFilePath(payload.filePath);
    const displayName = payload.displayName || payload.fileName || (filePath ? filePath.split(/[\\/]/).pop() : '');
    const fileName = payload.fileName || displayName || payload.id;
    const id = payload.id || fileName;
    if(!id) {
      return null;
    }

    const totalSize = Number.isFinite(payload.size) && payload.size > 0
      ? payload.size
      : (Number.isFinite(payload.totalBytes) && payload.totalBytes > 0 ? payload.totalBytes : 0);
    const loadedBytes = Number.isFinite(payload.receivedBytes) && payload.receivedBytes >= 0
      ? payload.receivedBytes
      : (Number.isFinite(payload.loaded) && payload.loaded >= 0 ? payload.loaded : 0);
    const status = payload.status || (
      payload.state === 'completed'
        ? DOWNLOAD_STATUS.COMPLETED
        : payload.state === 'cancelled'
          ? DOWNLOAD_STATUS.CANCELED
          : payload.state === 'interrupted'
            ? DOWNLOAD_STATUS.FAILED
            : DOWNLOAD_STATUS.DOWNLOADING
    );

    const existing = resolveEntry(id) || resolveEntry(fileName) || findEntryByDisplayName(displayName);
    const targetId = existing ? existing.id : id;

    if(!existing) {
      start({
        id: targetId,
        fileName,
        displayName: displayName || fileName,
        filePath,
        mimeType: payload.mimeType || '',
        type: payload.type || 'disc',
        size: totalSize,
        loaded: loadedBytes,
        peerId: payload.peerId,
        mid: payload.mid,
        timestamp: payload.timestamp
      });
    }

    if(status === DOWNLOAD_STATUS.COMPLETED) {
      complete(targetId, {
        size: totalSize || loadedBytes,
        displayName: displayName || undefined,
        filePath
      });
    } else if(status === DOWNLOAD_STATUS.CANCELED) {
      fail(targetId, 'DOWNLOAD_CANCELED');
    } else if(status === DOWNLOAD_STATUS.FAILED) {
      fail(targetId, payload.error || 'Download interrupted');
    } else if(existing) {
      updateProgress(targetId, {
        done: loadedBytes,
        total: totalSize,
        filePath
      });
    }

    return get(targetId);
  }

  function fail(idOrFileName, error) {
    const entry = resolveEntry(idOrFileName);
    if(!entry) {
      return false;
    }
    if(isCanceledError(error)) {
      entry.status = DOWNLOAD_STATUS.CANCELED;
      entry.error = null;
    } else {
      entry.status = DOWNLOAD_STATUS.FAILED;
      entry.error = normalizeErrorMessage(error);
    }
    entry.cancel = undefined;
    entry.updatedAt = Date.now();
    emit();
    return true;
  }

  function cancel(id) {
    const entry = resolveEntry(id);
    if(!entry || entry.status !== DOWNLOAD_STATUS.DOWNLOADING) {
      return false;
    }
    const cancelFn = entry.cancel;
    entry.cancel = undefined;
    entry.status = DOWNLOAD_STATUS.CANCELED;
    entry.error = null;
    entry.updatedAt = Date.now();
    emit();
    if(typeof cancelFn === 'function') {
      try {
        cancelFn();
      } catch{
        // Ignore downstream cancel errors after marking canceled.
      }
    }
    return true;
  }

  function retry(id) {
    const entry = resolveEntry(id);
    if(!entry || typeof entry.retry !== 'function') {
      return false;
    }
    entry.status = DOWNLOAD_STATUS.DOWNLOADING;
    entry.loaded = 0;
    entry.progress = 0;
    entry.error = null;
    entry.updatedAt = Date.now();
    emit();
    try {
      entry.retry();
      return true;
    } catch(error) {
      fail(entry.id, error);
      return false;
    }
  }

  function remove(id) {
    const entry = resolveEntry(id);
    if(!entry) {
      return false;
    }
    if(entry.status === DOWNLOAD_STATUS.DOWNLOADING && typeof entry.cancel === 'function') {
      try {
        entry.cancel();
      } catch{
        // Best-effort cancel before removal.
      }
    }
    cache.delete(entry.id);
    if(fileNameIndex.get(entry.fileName) === entry.id) {
      fileNameIndex.delete(entry.fileName);
    }
    emit();
    return true;
  }

  function clearCompleted({includeFailed = false} = {}) {
    let removed = 0;
    for(const [id, entry] of [...cache.entries()]) {
      const shouldRemove = entry.status === DOWNLOAD_STATUS.COMPLETED ||
        (includeFailed && (entry.status === DOWNLOAD_STATUS.FAILED || entry.status === DOWNLOAD_STATUS.CANCELED));
      if(shouldRemove) {
        cache.delete(id);
        if(fileNameIndex.get(entry.fileName) === id) {
          fileNameIndex.delete(entry.fileName);
        }
        removed += 1;
      }
    }
    if(removed > 0) {
      emit();
    }
    return removed;
  }

  function get(id) {
    const entry = resolveEntry(id);
    return entry ? toPublicEntry(entry) : undefined;
  }

  function getSnapshot() {
    if(cachedSnapshot) {
      return cachedSnapshot;
    }
    const rawItems = [...cache.values()].map(toPublicEntry);
    rawItems.sort((a, b) => {
      const aActive = a.status === DOWNLOAD_STATUS.DOWNLOADING ? 1 : 0;
      const bActive = b.status === DOWNLOAD_STATUS.DOWNLOADING ? 1 : 0;
      if(aActive !== bActive) {
        return bActive - aActive;
      }
      if(b.updatedAt !== a.updatedAt) {
        return b.updatedAt - a.updatedAt;
      }
      return b.timestamp - a.timestamp;
    });

    let activeCount = 0;
    let completedCount = 0;
    let failedCount = 0;
    for(const item of rawItems) {
      if(item.status === DOWNLOAD_STATUS.DOWNLOADING) {
        activeCount += 1;
      } else if(item.status === DOWNLOAD_STATUS.COMPLETED) {
        completedCount += 1;
      } else {
        failedCount += 1;
      }
    }

    cachedSnapshot = {
      items: rawItems,
      activeCount,
      completedCount,
      failedCount,
      totalCount: rawItems.length
    };
    return cachedSnapshot;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function clear() {
    if(cache.size === 0) {
      return;
    }
    cache.clear();
    fileNameIndex.clear();
    emit();
  }

  return {
    start,
    updateProgress,
    complete,
    fail,
    cancel,
    retry,
    remove,
    clearCompleted,
    setFilePath,
    syncNativeDownload,
    get,
    getSnapshot,
    subscribe,
    clear
  };
}

const downloadsRegistry = createDownloadsRegistry();
export {downloadsRegistry};
export default downloadsRegistry;
