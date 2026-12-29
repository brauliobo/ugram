import ButtonMenu from '@components/buttonMenu';
import confirmationPopup from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import {invalidateUgramHistorySummaryCache} from '@components/chat/ugramHistory';
import filterAsync from '@helpers/array/filterAsync';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';

const EMPTY_STATS = Object.freeze({
  savedMessages: 0,
  deletedMessages: 0,
  editedMessages: 0,
  keepFullHistory: false
});

const EMPTY_DOWNLOAD_STATUS = Object.freeze({
  peerId: undefined,
  running: false,
  completed: false,
  cancelled: false,
  savedCount: 0,
  totalCount: 0,
  pagesFetched: 0,
  floodWaitUntil: 0,
  error: ''
});

function toNonNegativeCount(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
}

function parseNumericId(value) {
  if(value === undefined || value === null || value === '') {
    return undefined;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : value;
}

export function normalizePeerHistoryStats(raw) {
  if(!raw || typeof raw !== 'object') {
    return {...EMPTY_STATS};
  }
  return {
    savedMessages: toNonNegativeCount(raw.savedMessages),
    deletedMessages: toNonNegativeCount(raw.deletedMessages),
    editedMessages: toNonNegativeCount(raw.editedMessages),
    keepFullHistory: Boolean(raw.keepFullHistory)
  };
}

export function normalizeDownloadStatus(peerId, raw) {
  if(!raw || typeof raw !== 'object') {
    return {...EMPTY_DOWNLOAD_STATUS, peerId};
  }
  return {
    peerId: raw.peerId ?? peerId,
    running: Boolean(raw.running),
    completed: Boolean(raw.completed),
    cancelled: Boolean(raw.cancelled),
    savedCount: toNonNegativeCount(raw.savedCount),
    totalCount: toNonNegativeCount(raw.totalCount),
    pagesFetched: toNonNegativeCount(raw.pagesFetched),
    floodWaitUntil: toNonNegativeCount(raw.floodWaitUntil),
    error: typeof raw.error === 'string' ? raw.error : ''
  };
}

export async function loadChatHistoryDownloader(injectedDownloader) {
  if(injectedDownloader) {
    return injectedDownloader;
  }
  try {
    const mod = await import('@/ugram/storage/chatHistoryDownloader');
    return mod?.chatHistoryDownloader || mod?.default || mod;
  } catch(_err) {
    return undefined;
  }
}

export async function getPeerHistoryStatsSafe(managers = rootScope.managers, peerId) {
  const appUgramManager = managers?.appUgramManager;
  if(!appUgramManager || peerId === undefined || peerId === null) {
    return {...EMPTY_STATS};
  }
  let rawStats;
  try {
    if(typeof appUgramManager.getPeerHistoryStats === 'function') {
      rawStats = await appUgramManager.getPeerHistoryStats(peerId);
    }
  } catch(_err) {
    rawStats = undefined;
  }
  const normalized = normalizePeerHistoryStats(rawStats);
  if((!rawStats || typeof rawStats.keepFullHistory !== 'boolean') && typeof appUgramManager.isKeepFullChatHistory === 'function') {
    try {
      normalized.keepFullHistory = Boolean(await appUgramManager.isKeepFullChatHistory(peerId));
    } catch(_err) {
      // keep default false
    }
  }
  return normalized;
}

function collectCandidateChats(peerId, chat) {
  const seen = new Set();
  const candidates = [];
  const push = (candidate) => {
    if(!candidate || seen.has(candidate)) {
      return;
    }
    if(candidate.peerId !== undefined && candidate.peerId !== peerId) {
      return;
    }
    seen.add(candidate);
    candidates.push(candidate);
  };
  push(chat);
  if(Array.isArray(appImManager?.chats)) {
    for(const openChat of appImManager.chats) {
      push(openChat);
    }
  }
  push(appImManager?.chat);
  return candidates;
}

export function purgeDeletedBubblesFromOpenChats(peerId, chat) {
  const allMids = new Set();
  const candidates = collectCandidateChats(peerId, chat);

  for(const openChat of candidates) {
    const bubblesApi = openChat?.bubbles;
    if(!bubblesApi) {
      continue;
    }

    const fullMids = new Set();
    const domNodes = new Set();

    if(bubblesApi.bubbles && typeof bubblesApi.bubbles === 'object') {
      for(const [fullMid, bubbleEl] of Object.entries(bubblesApi.bubbles)) {
        if(!bubbleEl?.classList?.contains?.('is-ugram-deleted')) {
          continue;
        }
        fullMids.add(fullMid);
        domNodes.add(bubbleEl);
        const mid = parseNumericId(bubbleEl.dataset?.mid ?? bubbleEl._ugramContext?.message?.mid ?? fullMid.split('_').pop());
        if(mid !== undefined) {
          allMids.add(mid);
        }
      }
    }

    const deletedEls = bubblesApi.chatInner?.querySelectorAll?.('.bubble.is-ugram-deleted');
    if(deletedEls) {
      for(const bubbleEl of deletedEls) {
        domNodes.add(bubbleEl);
        const mid = parseNumericId(bubbleEl.dataset?.mid ?? bubbleEl._ugramContext?.message?.mid);
        if(mid !== undefined) {
          allMids.add(mid);
          fullMids.add(`${peerId}_${mid}`);
        }
      }
    }

    if(fullMids.size && typeof bubblesApi.deleteMessagesByIds === 'function') {
      bubblesApi.deleteMessagesByIds([...fullMids], false);
    }

    const affectedGroups = new Set();
    const affectedDateGroups = new Set();
    for(const bubbleEl of domNodes) {
      if(bubbleEl?.isConnected) {
        const group = bubbleEl.closest?.('.bubbles-group');
        const dateGroup = bubbleEl.closest?.('.bubbles-date-group');
        if(group) {
          affectedGroups.add(group);
        }
        if(dateGroup) {
          affectedDateGroups.add(dateGroup);
        }
        bubbleEl.remove();
      }
    }

    for(const group of affectedGroups) {
      if(group.isConnected && !group.querySelector('.bubble:not(.is-date)')) {
        group.remove();
      }
    }
    for(const dateGroup of affectedDateGroups) {
      if(dateGroup.isConnected && !dateGroup.querySelector('.bubble:not(.is-date)')) {
        dateGroup.remove();
      }
    }
  }

  invalidateUgramHistorySummaryCache(peerId);

  const midsList = [...allMids];
  if(midsList.length) {
    rootScope.dispatchEventSingle?.('ugram_deletions_cleared', {peerId, mids: midsList});
  }
  rootScope.dispatchEvent?.('ugram_history_updated', {peerId});
  return midsList;
}

export async function toggleDownloadFullHistory({
  peerId,
  managers = rootScope.managers,
  downloader,
  notify = toastNew
} = {}) {
  const dl = await loadChatHistoryDownloader(downloader);
  if(!dl) {
    notify({langPackKey: 'ChatHistory.DownloadFailed'});
    return {action: 'failed', savedCount: 0};
  }
  const currentStatus = normalizeDownloadStatus(peerId, dl.getStatus?.(peerId));
  if(currentStatus.running) {
    try {
      const stopResult = await dl.stop?.(peerId);
      const nextStatus = normalizeDownloadStatus(peerId, stopResult || dl.getStatus?.(peerId));
      const savedCount = nextStatus.savedCount || currentStatus.savedCount;
      notify({
        langPackKey: 'ChatHistory.DownloadStopped',
        langPackArguments: [savedCount]
      });
      return {action: 'stopped', savedCount};
    } catch(_err) {
      notify({langPackKey: 'ChatHistory.DownloadFailed'});
      return {action: 'failed', savedCount: currentStatus.savedCount};
    }
  }

  notify({langPackKey: 'ChatHistory.DownloadStarted'});
  try {
    const startResult = dl.start?.(peerId, {managers});
    if(startResult && typeof startResult.then === 'function') {
      void startResult.then((finalRaw) => {
        const finalStatus = normalizeDownloadStatus(peerId, finalRaw || dl.getStatus?.(peerId));
        if(finalStatus.cancelled) {
          return;
        }
        if(finalStatus.error) {
          notify({langPackKey: 'ChatHistory.DownloadFailed'});
          return;
        }
        if(finalStatus.completed) {
          notify({
            langPackKey: 'ChatHistory.DownloadDone',
            langPackArguments: [finalStatus.savedCount]
          });
        }
      }).catch(() => {
        notify({langPackKey: 'ChatHistory.DownloadFailed'});
      });
    }
    return {action: 'started', savedCount: currentStatus.savedCount};
  } catch(_err) {
    notify({langPackKey: 'ChatHistory.DownloadFailed'});
    return {action: 'failed', savedCount: 0};
  }
}

export async function toggleKeepFullHistory({
  peerId,
  enabled,
  managers = rootScope.managers,
  notify = toastNew
} = {}) {
  const appUgramManager = managers?.appUgramManager;
  let nextValue = enabled;
  if(typeof nextValue !== 'boolean') {
    const current = typeof appUgramManager?.isKeepFullChatHistory === 'function' ?
      Boolean(await appUgramManager.isKeepFullChatHistory(peerId)) :
      (await getPeerHistoryStatsSafe(managers, peerId)).keepFullHistory;
    nextValue = !current;
  }
  let effective = nextValue;
  if(typeof appUgramManager?.setKeepFullChatHistory === 'function') {
    const result = await appUgramManager.setKeepFullChatHistory(peerId, nextValue);
    if(typeof result === 'boolean') {
      effective = result;
    }
  }
  rootScope.dispatchEvent?.('ugram_history_updated', {peerId});
  notify({
    langPackKey: effective ? 'ChatHistory.KeepFullEnabled' : 'ChatHistory.KeepFullDisabled'
  });
  return effective;
}

export async function openExportChatHistory({
  peerId,
  threadId,
  managers = rootScope.managers,
  openExport
} = {}) {
  const payload = {
    peerId,
    threadId,
    scope: threadId ? 'topic' : 'chat',
    managers
  };
  if(typeof openExport === 'function') {
    return openExport(payload);
  }
  const {showExportDataPopup} = await import('@components/popups/exportData');
  return showExportDataPopup(payload);
}

export async function removeDeletedMessagesWithConfirmation({
  peerId,
  count,
  chat,
  managers = rootScope.managers,
  confirm = confirmationPopup,
  notify = toastNew
} = {}) {
  const resolvedCount = typeof count === 'number' ?
    toNonNegativeCount(count) :
    (await getPeerHistoryStatsSafe(managers, peerId)).deletedMessages;

  try {
    await confirm({
      peerId,
      titleLangKey: 'ChatHistory.RemoveDeletedTitle',
      descriptionLangKey: 'ChatHistory.RemoveDeletedConfirm',
      descriptionLangArgs: [resolvedCount],
      button: {
        langKey: 'ChatHistory.ConfirmRemove',
        isDanger: true
      }
    });
  } catch(_err) {
    return {confirmed: false, removed: 0};
  }

  const removedRaw = await managers?.appUgramManager?.clearMessageDeletions?.(peerId);
  const removed = typeof removedRaw === 'number' ? toNonNegativeCount(removedRaw) : resolvedCount;
  purgeDeletedBubblesFromOpenChats(peerId, chat);
  notify({
    langPackKey: 'ChatHistory.RemoveDeletedDone',
    langPackArguments: [removed]
  });
  return {confirmed: true, removed};
}

export async function clearEditHistoryWithConfirmation({
  peerId,
  managers = rootScope.managers,
  confirm = confirmationPopup,
  notify = toastNew
} = {}) {
  try {
    await confirm({
      peerId,
      titleLangKey: 'ChatHistory.ClearEditsTitle',
      descriptionLangKey: 'ChatHistory.ClearEditsConfirm',
      button: {
        langKey: 'ChatHistory.ConfirmClear',
        isDanger: true
      }
    });
  } catch(_err) {
    return {confirmed: false, cleared: 0};
  }

  const clearedRaw = await managers?.appUgramManager?.clearMessageEdits?.(peerId);
  const cleared = typeof clearedRaw === 'number' ? toNonNegativeCount(clearedRaw) : 0;
  invalidateUgramHistorySummaryCache(peerId);
  rootScope.dispatchEvent?.('ugram_history_updated', {peerId});
  notify({langPackKey: 'ChatHistory.ClearEditsDone'});
  return {confirmed: true, cleared};
}

export async function clearOfflineCopyWithConfirmation({
  peerId,
  count,
  managers = rootScope.managers,
  confirm = confirmationPopup,
  notify = toastNew
} = {}) {
  const resolvedCount = typeof count === 'number' ?
    toNonNegativeCount(count) :
    (await getPeerHistoryStatsSafe(managers, peerId)).savedMessages;

  try {
    await confirm({
      peerId,
      titleLangKey: 'ChatHistory.ClearOfflineCopyTitle',
      descriptionLangKey: 'ChatHistory.ClearOfflineCopyConfirm',
      descriptionLangArgs: [resolvedCount],
      button: {
        langKey: 'ChatHistory.ConfirmClear',
        isDanger: true
      }
    });
  } catch(_err) {
    return {confirmed: false, cleared: 0};
  }

  const clearedRaw = await managers?.appUgramManager?.clearPeerCachedMessages?.(peerId);
  const cleared = typeof clearedRaw === 'number' ? toNonNegativeCount(clearedRaw) : resolvedCount;
  rootScope.dispatchEvent?.('ugram_history_updated', {peerId});
  notify({langPackKey: 'ChatHistory.ClearOfflineCopyDone'});
  return {confirmed: true, cleared};
}

export async function clearAllSavedHistoryWithConfirmation({
  peerId,
  chat,
  managers = rootScope.managers,
  confirm = confirmationPopup,
  notify = toastNew
} = {}) {
  try {
    await confirm({
      peerId,
      titleLangKey: 'ChatHistory.ClearAllSavedTitle',
      descriptionLangKey: 'ChatHistory.ClearAllSavedConfirm',
      button: {
        langKey: 'ChatHistory.ConfirmClear',
        isDanger: true
      }
    });
  } catch(_err) {
    return {confirmed: false, result: undefined};
  }

  const result = await managers?.appUgramManager?.clearAllPeerSavedHistory?.(peerId);
  purgeDeletedBubblesFromOpenChats(peerId, chat);
  notify({langPackKey: 'ChatHistory.ClearAllSavedDone'});
  return {confirmed: true, result};
}

async function defaultOpenChatHistoryModal(options) {
  const {openChatHistoryModal} = await import('@components/chat/history/chatHistoryModalMount');
  return openChatHistoryModal(options);
}

export async function buildChatHistorySubmenuButtons({
  peerId,
  threadId,
  chat,
  managers = rootScope.managers,
  downloader,
  confirm = confirmationPopup,
  notify = toastNew,
  openExport,
  openModal = defaultOpenChatHistoryModal
} = {}) {
  const [stats, dl] = await Promise.all([
    getPeerHistoryStatsSafe(managers, peerId),
    loadChatHistoryDownloader(downloader)
  ]);
  const dlStatus = normalizeDownloadStatus(peerId, dl?.getStatus?.(peerId));
  const isDownloading = dlStatus.running;
  const keepFull = stats.keepFullHistory;

  return [
    {
      icon: isDownloading ? 'stop' : 'download',
      text: isDownloading ? 'ChatHistory.StopDownload' : 'ChatHistory.DownloadFull',
      onClick: () => toggleDownloadFullHistory({peerId, managers, downloader: dl, notify})
    },
    {
      icon: keepFull ? 'checkround_filled' : 'saved',
      text: keepFull ? 'ChatHistory.KeepFullActive' : 'ChatHistory.KeepFull',
      onClick: () => toggleKeepFullHistory({peerId, enabled: !keepFull, managers, notify})
    },
    {
      icon: 'forward',
      text: 'ChatHistory.Export',
      separatorDown: true,
      onClick: () => openExportChatHistory({peerId, threadId, managers, openExport})
    },
    {
      icon: 'delete',
      danger: true,
      text: 'ChatHistory.RemoveDeleted',
      onClick: () => removeDeletedMessagesWithConfirmation({
        peerId,
        count: stats.deletedMessages,
        chat,
        managers,
        confirm,
        notify
      }),
      verify: () => stats.deletedMessages > 0
    },
    {
      icon: 'edit',
      text: 'ChatHistory.ClearEdits',
      onClick: () => clearEditHistoryWithConfirmation({
        peerId,
        managers,
        confirm,
        notify
      }),
      verify: () => stats.editedMessages > 0
    },
    {
      icon: 'deleteleft',
      text: 'ChatHistory.ClearOfflineCopy',
      onClick: () => clearOfflineCopyWithConfirmation({
        peerId,
        count: stats.savedMessages,
        managers,
        confirm,
        notify
      }),
      verify: () => stats.savedMessages > 0
    },
    {
      icon: 'settings',
      text: 'ChatHistory.Manage',
      onClick: () => openModal({peerId, threadId, chat, managers, downloader: dl})
    }
  ];
}

export async function createChatHistorySubmenu(options, {middleware} = {}) {
  const buttons = await buildChatHistorySubmenuButtons(options);
  if(middleware && !middleware()) {
    return;
  }
  const filteredButtons = await filterAsync(buttons, (button) => button.verify?.() ?? true);
  if((middleware && !middleware()) || !filteredButtons.length) {
    return;
  }
  const menu = await ButtonMenu({buttons: filteredButtons});
  return menu;
}
