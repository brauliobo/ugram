import formatBytesPure from '@helpers/formatBytesPure';
import downloadsRegistry, {DOWNLOAD_STATUS} from '@lib/downloadsRegistry';
import {getPlatformDownloads} from '@/ugram/platform';

export const DOWNLOAD_FILTERS = Object.freeze({
  ALL: 'all',
  ACTIVE: 'active',
  COMPLETED: 'completed',
  FAILED: 'failed'
});

const VALID_FILTERS = new Set(Object.values(DOWNLOAD_FILTERS));

export function getNativeDownloadsApi(win = typeof window !== 'undefined' ? window : undefined) {
  const api = getPlatformDownloads(win);
  if(!api || typeof api !== 'object') {
    return null;
  }
  const hasCallable = typeof api.getDownloadsDir === 'function' ||
    typeof api.chooseDownloadsDir === 'function' ||
    typeof api.openFile === 'function' ||
    typeof api.showInFolder === 'function' ||
    typeof api.saveFileAs === 'function';
  return hasCallable ? api : null;
}

export function formatDownloadSize(bytes) {
  if(!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  return formatBytesPure(bytes);
}

export function getDownloadProgressPercent(item) {
  if(!item) {
    return 0;
  }
  if(item.status === DOWNLOAD_STATUS.COMPLETED) {
    return 100;
  }
  if(Number.isFinite(item.progress)) {
    return Math.max(0, Math.min(100, Math.round(item.progress * 100)));
  }
  if(Number.isFinite(item.size) && item.size > 0 && Number.isFinite(item.loaded)) {
    return Math.max(0, Math.min(100, Math.round((item.loaded / item.size) * 100)));
  }
  return 0;
}

export function formatDownloadStatusText(item) {
  if(!item) {
    return '';
  }
  if(item.status === DOWNLOAD_STATUS.DOWNLOADING) {
    const percent = getDownloadProgressPercent(item);
    if(item.size > 0) {
      return `${formatDownloadSize(item.loaded)} / ${formatDownloadSize(item.size)} · ${percent}%`;
    }
    if(item.loaded > 0) {
      return `${formatDownloadSize(item.loaded)} · Downloading…`;
    }
    return 'Downloading…';
  }
  if(item.status === DOWNLOAD_STATUS.COMPLETED) {
    return item.size > 0 ? `${formatDownloadSize(item.size)} · Completed` : 'Completed';
  }
  if(item.status === DOWNLOAD_STATUS.CANCELED) {
    return 'Canceled';
  }
  return item.error ? `Failed · ${item.error}` : 'Failed';
}

function matchesFilter(item, filter) {
  if(filter === DOWNLOAD_FILTERS.ACTIVE) {
    return item.status === DOWNLOAD_STATUS.DOWNLOADING;
  }
  if(filter === DOWNLOAD_FILTERS.COMPLETED) {
    return item.status === DOWNLOAD_STATUS.COMPLETED;
  }
  if(filter === DOWNLOAD_FILTERS.FAILED) {
    return item.status === DOWNLOAD_STATUS.FAILED || item.status === DOWNLOAD_STATUS.CANCELED;
  }
  return true;
}

function matchesQuery(item, normalizedQuery) {
  if(!normalizedQuery) {
    return true;
  }
  const haystack = `${item.displayName || ''} ${item.fileName || ''} ${item.mimeType || ''} ${item.filePath || ''}`.toLowerCase();
  return haystack.includes(normalizedQuery);
}

export function filterDownloads(items, {
  filter = DOWNLOAD_FILTERS.ALL,
  query = '',
  peerId,
  minDate = 0,
  maxDate = 0
} = {}) {
  if(!Array.isArray(items) || items.length === 0) {
    return [];
  }
  const normalizedQuery = typeof query === 'string' ? query.trim().toLowerCase() : '';
  const hasPeerFilter = peerId !== undefined && peerId !== null && peerId !== '' && peerId !== 0;

  return items.filter((item) => {
    if(!item) {
      return false;
    }
    if(!matchesFilter(item, filter)) {
      return false;
    }
    if(!matchesQuery(item, normalizedQuery)) {
      return false;
    }
    if(hasPeerFilter && String(item.peerId) !== String(peerId)) {
      return false;
    }
    if(minDate > 0 || maxDate > 0) {
      const tsSeconds = Number.isFinite(item.timestamp) ? Math.floor(item.timestamp / 1000) : 0;
      if(minDate > 0 && tsSeconds < minDate) {
        return false;
      }
      if(maxDate > 0 && tsSeconds > maxDate) {
        return false;
      }
    }
    return true;
  });
}

export function createDownloadsModel({
  registry = downloadsRegistry,
  onOpenMessage,
  onRetry,
  onFallbackDownload,
  nativeApi = getNativeDownloadsApi()
} = {}) {
  let filter = DOWNLOAD_FILTERS.ALL;
  let query = '';
  let downloadsDir = '';
  let disposed = false;
  let registrySnapshot = registry.getSnapshot();
  const listeners = new Set();

  const canChooseFolder = Boolean(nativeApi && typeof nativeApi.chooseDownloadsDir === 'function');
  const canOpenFile = Boolean(nativeApi && typeof nativeApi.openFile === 'function');
  const canShowInFolder = Boolean(nativeApi && typeof nativeApi.showInFolder === 'function');
  const isNativeDesktop = Boolean(nativeApi);

  function buildSnapshot() {
    const items = filterDownloads(registrySnapshot.items, {filter, query});
    return {
      filter,
      query,
      items,
      downloadsDir,
      isNativeDesktop,
      canChooseFolder,
      canOpenFile,
      canShowInFolder,
      counts: {
        all: registrySnapshot.totalCount,
        active: registrySnapshot.activeCount,
        completed: registrySnapshot.completedCount,
        failed: registrySnapshot.failedCount
      },
      hasCompleted: registrySnapshot.completedCount > 0,
      hasFinished: registrySnapshot.completedCount > 0 || registrySnapshot.failedCount > 0,
      isEmpty: items.length === 0
    };
  }

  let snapshot = buildSnapshot();

  function emit() {
    if(disposed) {
      return;
    }
    snapshot = buildSnapshot();
    for(const listener of listeners) {
      listener(snapshot);
    }
  }

  const unsubscribeRegistry = registry.subscribe((next) => {
    registrySnapshot = next;
    emit();
  });

  const nativeCleanups = [];
  if(nativeApi && typeof registry.syncNativeDownload === 'function') {
    if(typeof nativeApi.onProgress === 'function') {
      const unsub = nativeApi.onProgress((payload) => {
        registry.syncNativeDownload(payload);
      });
      if(typeof unsub === 'function') {
        nativeCleanups.push(unsub);
      }
    }
    if(typeof nativeApi.onCompleted === 'function') {
      const unsub = nativeApi.onCompleted((payload) => {
        registry.syncNativeDownload(payload);
      });
      if(typeof unsub === 'function') {
        nativeCleanups.push(unsub);
      }
    }
  }

  async function refreshDownloadsDir() {
    if(!nativeApi || typeof nativeApi.getDownloadsDir !== 'function') {
      return '';
    }
    try {
      const result = await nativeApi.getDownloadsDir();
      const nextDir = typeof result === 'string' ? result : (result?.downloadsDir || '');
      if(!disposed && nextDir !== downloadsDir) {
        downloadsDir = nextDir;
        emit();
      }
      return downloadsDir;
    } catch{
      return downloadsDir;
    }
  }

  if(nativeApi && typeof nativeApi.getDownloadsDir === 'function') {
    void refreshDownloadsDir();
  }

  async function chooseDownloadsDir() {
    if(!canChooseFolder) {
      return {ok: false, canceled: true, downloadsDir};
    }
    try {
      const result = await nativeApi.chooseDownloadsDir();
      const nextDir = typeof result === 'string' ? result : (result?.downloadsDir || '');
      if(!disposed && !result?.canceled && nextDir) {
        downloadsDir = nextDir;
        emit();
      }
      return result || {ok: false, canceled: true, downloadsDir};
    } catch(error) {
      return {ok: false, canceled: false, downloadsDir, error: error?.message || 'Failed to choose folder'};
    }
  }

  function setFilter(nextFilter) {
    const resolved = VALID_FILTERS.has(nextFilter) ? nextFilter : DOWNLOAD_FILTERS.ALL;
    if(resolved === filter) {
      return;
    }
    filter = resolved;
    emit();
  }

  function setQuery(nextQuery) {
    const value = typeof nextQuery === 'string' ? nextQuery : '';
    if(value === query) {
      return;
    }
    query = value;
    emit();
  }

  function cancelDownload(id) {
    return registry.cancel(id);
  }

  function retryDownload(id) {
    if(typeof onRetry === 'function') {
      return onRetry(id, registry.get(id));
    }
    return registry.retry(id);
  }

  function removeDownload(id) {
    return registry.remove(id);
  }

  function clearCompleted(options) {
    return registry.clearCompleted(options);
  }

  function jumpToMessage(item) {
    if(!item || item.peerId === undefined || item.peerId === null) {
      return false;
    }
    if(typeof onOpenMessage !== 'function') {
      return false;
    }
    onOpenMessage({
      peerId: item.peerId,
      lastMsgId: item.mid
    });
    return true;
  }

  async function openDownload(item) {
    if(!item) {
      return {ok: false, mode: 'none'};
    }
    if(item.filePath && canOpenFile) {
      try {
        const result = await nativeApi.openFile(item.filePath);
        if(result?.ok !== false) {
          return {ok: true, mode: 'native', filePath: item.filePath};
        }
      } catch{
        // Fall through to web fallback when native open fails.
      }
    }
    if(typeof onFallbackDownload === 'function') {
      await onFallbackDownload(item);
      return {ok: true, mode: 'fallback'};
    }
    if(jumpToMessage(item)) {
      return {ok: true, mode: 'chat'};
    }
    if(item.canRetry && retryDownload(item.id)) {
      return {ok: true, mode: 'retry'};
    }
    return {ok: false, mode: 'none'};
  }

  async function showDownloadInFolder(item) {
    if(!item) {
      return {ok: false, mode: 'none'};
    }
    if(item.filePath && canShowInFolder) {
      try {
        const result = await nativeApi.showInFolder(item.filePath);
        if(result?.ok !== false) {
          return {ok: true, mode: 'native', filePath: item.filePath};
        }
      } catch{
        // Fall through to chat/web fallback.
      }
    }
    if(jumpToMessage(item)) {
      return {ok: true, mode: 'chat'};
    }
    if(typeof onFallbackDownload === 'function') {
      await onFallbackDownload(item);
      return {ok: true, mode: 'fallback'};
    }
    return {ok: false, mode: 'none'};
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function getSnapshot() {
    return snapshot;
  }

  function dispose() {
    if(disposed) {
      return;
    }
    disposed = true;
    unsubscribeRegistry();
    for(const cleanup of nativeCleanups) {
      try {
        cleanup();
      } catch{}
    }
    nativeCleanups.length = 0;
    listeners.clear();
  }

  return {
    getSnapshot,
    subscribe,
    setFilter,
    setQuery,
    refreshDownloadsDir,
    chooseDownloadsDir,
    openDownload,
    showDownloadInFolder,
    cancelDownload,
    retryDownload,
    removeDownload,
    clearCompleted,
    jumpToMessage,
    dispose
  };
}
