import formatBytesPure from '@helpers/formatBytesPure';
import downloadsRegistry, {DOWNLOAD_STATUS} from '@lib/downloadsRegistry';

export const DOWNLOAD_FILTERS = Object.freeze({
  ALL: 'all',
  ACTIVE: 'active',
  COMPLETED: 'completed',
  FAILED: 'failed'
});

const VALID_FILTERS = new Set(Object.values(DOWNLOAD_FILTERS));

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
  const haystack = `${item.displayName || ''} ${item.fileName || ''} ${item.mimeType || ''}`.toLowerCase();
  return haystack.includes(normalizedQuery);
}

export function createDownloadsModel({
  registry = downloadsRegistry,
  onOpenMessage,
  onRetry
} = {}) {
  let filter = DOWNLOAD_FILTERS.ALL;
  let query = '';
  let disposed = false;
  let registrySnapshot = registry.getSnapshot();
  const listeners = new Set();

  function buildSnapshot() {
    const normalizedQuery = query.trim().toLowerCase();
    const items = registrySnapshot.items.filter(
      (item) => matchesFilter(item, filter) && matchesQuery(item, normalizedQuery)
    );
    return {
      filter,
      query,
      items,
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
    listeners.clear();
  }

  return {
    getSnapshot,
    subscribe,
    setFilter,
    setQuery,
    cancelDownload,
    retryDownload,
    removeDownload,
    clearCompleted,
    jumpToMessage,
    dispose
  };
}
