import getPeerTitle from '@components/wrappers/getPeerTitle';
import rootScope from '@lib/rootScope';
import {
  clearAllSavedHistoryWithConfirmation,
  clearEditHistoryWithConfirmation,
  clearOfflineCopyWithConfirmation,
  getPeerHistoryStatsSafe,
  loadChatHistoryDownloader,
  normalizeDownloadStatus,
  normalizePeerHistoryStats,
  openExportChatHistory,
  removeDeletedMessagesWithConfirmation,
  toggleDownloadFullHistory,
  toggleKeepFullHistory
} from '@components/chat/history/chatHistoryActions';

export function createChatHistoryModalController({
  peerId,
  threadId,
  chat,
  managers = rootScope.managers,
  downloader,
  deps = {}
} = {}) {
  const resolvePeerTitle = deps.getPeerTitle || ((id) => getPeerTitle({peerId: id, plainText: true}));
  const confirm = deps.confirm;
  const notify = deps.notify;
  const openExport = deps.openExport;
  const eventsTarget = deps.rootScope || rootScope;

  let disposed = false;
  let resolvedDownloader = downloader;
  let unsubscribeDownloader;
  let historyUpdatedHandler;
  let historyClearedHandler;
  const listeners = new Set();

  let state = {
    peerId,
    threadId,
    peerTitle: '',
    loading: true,
    busyAction: null,
    error: '',
    stats: normalizePeerHistoryStats(undefined),
    downloadStatus: normalizeDownloadStatus(peerId, undefined)
  };

  function getSnapshot() {
    return {
      ...state,
      stats: {...state.stats},
      downloadStatus: {...state.downloadStatus}
    };
  }

  function emit() {
    if(disposed) {
      return;
    }
    const snapshot = getSnapshot();
    for(const listener of listeners) {
      listener(snapshot);
    }
  }

  function setState(patch) {
    if(disposed) {
      return;
    }
    state = {...state, ...patch};
    emit();
  }

  function subscribe(listener) {
    if(typeof listener !== 'function') {
      return () => {};
    }
    listeners.add(listener);
    listener(getSnapshot());
    return () => {
      listeners.delete(listener);
    };
  }

  async function refreshStats() {
    if(disposed) {
      return state.stats;
    }
    const stats = await getPeerHistoryStatsSafe(managers, peerId);
    if(!disposed) {
      setState({stats});
    }
    return stats;
  }

  function bindDownloader(dl) {
    if(!dl || disposed || unsubscribeDownloader) {
      return;
    }
    const current = normalizeDownloadStatus(peerId, dl.getStatus?.(peerId));
    setState({downloadStatus: current});
    if(typeof dl.subscribe === 'function') {
      unsubscribeDownloader = dl.subscribe(peerId, (nextRaw) => {
        if(disposed) {
          return;
        }
        const nextStatus = normalizeDownloadStatus(peerId, nextRaw);
        const wasRunning = state.downloadStatus.running;
        setState({downloadStatus: nextStatus});
        if(wasRunning && !nextStatus.running) {
          void refreshStats();
        }
      });
    }
  }

  function bindRootScopeEvents() {
    if(!eventsTarget?.addEventListener || historyUpdatedHandler) {
      return;
    }
    historyUpdatedHandler = (payload) => {
      if(disposed) {
        return;
      }
      if(payload?.peerId !== undefined && payload.peerId !== peerId) {
        return;
      }
      void refreshStats();
    };
    historyClearedHandler = () => {
      if(disposed) {
        return;
      }
      void refreshStats();
    };
    eventsTarget.addEventListener('ugram_history_updated', historyUpdatedHandler);
    eventsTarget.addEventListener('ugram_history_cleared', historyClearedHandler);
  }

  async function load() {
    if(disposed) {
      return getSnapshot();
    }
    setState({loading: true, error: ''});
    bindRootScopeEvents();
    try {
      const [titleResult, stats, dl] = await Promise.all([
        Promise.resolve().then(() => resolvePeerTitle(peerId)).catch(() => ''),
        getPeerHistoryStatsSafe(managers, peerId),
        loadChatHistoryDownloader(resolvedDownloader)
      ]);
      if(disposed) {
        return getSnapshot();
      }
      resolvedDownloader = dl;
      setState({
        peerTitle: typeof titleResult === 'string' ? titleResult : '',
        stats,
        loading: false,
        error: ''
      });
      bindDownloader(dl);
    } catch(err) {
      if(!disposed) {
        setState({
          loading: false,
          error: err?.message || 'Could not load chat history'
        });
      }
    }
    return getSnapshot();
  }

  async function runBusyAction(actionName, fn) {
    if(disposed || state.busyAction) {
      return;
    }
    setState({busyAction: actionName});
    try {
      return await fn();
    } finally {
      if(!disposed) {
        setState({busyAction: null});
      }
    }
  }

  async function toggleKeepFull(nextEnabled) {
    return runBusyAction('keepFull', async() => {
      const target = typeof nextEnabled === 'boolean' ? nextEnabled : !state.stats.keepFullHistory;
      const effective = await toggleKeepFullHistory({
        peerId,
        enabled: target,
        managers,
        notify
      });
      if(!disposed) {
        setState({
          stats: {
            ...state.stats,
            keepFullHistory: effective
          }
        });
      }
      await refreshStats();
      return effective;
    });
  }

  async function toggleDownload() {
    return runBusyAction('download', async() => {
      const dl = resolvedDownloader || await loadChatHistoryDownloader(downloader);
      resolvedDownloader = dl;
      bindDownloader(dl);
      const outcome = await toggleDownloadFullHistory({
        peerId,
        managers,
        downloader: dl,
        notify
      });
      if(dl && !disposed) {
        setState({
          downloadStatus: normalizeDownloadStatus(peerId, dl.getStatus?.(peerId))
        });
      }
      await refreshStats();
      return outcome;
    });
  }

  async function exportHistory() {
    return openExportChatHistory({
      peerId,
      threadId,
      managers,
      openExport
    });
  }

  async function removeDeleted() {
    if(state.stats.deletedMessages <= 0) {
      return {confirmed: false, removed: 0};
    }
    return runBusyAction('removeDeleted', async() => {
      const res = await removeDeletedMessagesWithConfirmation({
        peerId,
        count: state.stats.deletedMessages,
        chat,
        managers,
        confirm,
        notify
      });
      if(res.confirmed) {
        await refreshStats();
      }
      return res;
    });
  }

  async function clearEdits() {
    if(state.stats.editedMessages <= 0) {
      return {confirmed: false, cleared: 0};
    }
    return runBusyAction('clearEdits', async() => {
      const res = await clearEditHistoryWithConfirmation({
        peerId,
        managers,
        confirm,
        notify
      });
      if(res.confirmed) {
        await refreshStats();
      }
      return res;
    });
  }

  async function clearOfflineCopy() {
    if(state.stats.savedMessages <= 0) {
      return {confirmed: false, cleared: 0};
    }
    return runBusyAction('clearOffline', async() => {
      const res = await clearOfflineCopyWithConfirmation({
        peerId,
        count: state.stats.savedMessages,
        managers,
        confirm,
        notify
      });
      if(res.confirmed) {
        await refreshStats();
      }
      return res;
    });
  }

  async function clearAllSaved() {
    return runBusyAction('clearAll', async() => {
      const res = await clearAllSavedHistoryWithConfirmation({
        peerId,
        chat,
        managers,
        confirm,
        notify
      });
      if(res.confirmed) {
        await refreshStats();
      }
      return res;
    });
  }

  function dispose() {
    if(disposed) {
      return;
    }
    disposed = true;
    unsubscribeDownloader?.();
    unsubscribeDownloader = undefined;
    if(eventsTarget?.removeEventListener) {
      if(historyUpdatedHandler) {
        eventsTarget.removeEventListener('ugram_history_updated', historyUpdatedHandler);
      }
      if(historyClearedHandler) {
        eventsTarget.removeEventListener('ugram_history_cleared', historyClearedHandler);
      }
    }
    historyUpdatedHandler = undefined;
    historyClearedHandler = undefined;
    listeners.clear();
  }

  return {
    getSnapshot,
    subscribe,
    load,
    refreshStats,
    toggleKeepFull,
    toggleDownload,
    exportHistory,
    removeDeleted,
    clearEdits,
    clearOfflineCopy,
    clearAllSaved,
    dispose
  };
}
