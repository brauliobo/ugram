import {reactive} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import {FOLDER_ID_ALL} from '@appManagers/constants';
import {dialogsStore, getFolderDialogs} from '@stores/dialogs';
import {getPeer, peersSource} from '@stores/peers';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import rootScope from '@lib/rootScope';
import {
  readColdStartSnapshot,
  setColdStartDismissHook
} from '@/ugram/coldStartSnapshot';
import ColdChatlistVapor from '@/ugram/ColdChatlistVapor.vue';
import backend from '@backend';

const MAX_VAPOR_COLD_ROWS = 20;

let activeHost = null;

function formatPeerDisplayName(peer, fallback) {
  if(!peer) {
    return fallback || '';
  }
  if(peer.title) {
    return String(peer.title).trim() || fallback || '';
  }
  const full = [peer.first_name, peer.last_name].filter(Boolean).join(' ').trim();
  return full || (peer.username ? `@${peer.username}` : '') || fallback || '';
}

function getPeerInitials(title) {
  const clean = String(title || '').trim();
  if(!clean) {
    return '';
  }
  const parts = clean.split(/\s+/).filter(Boolean);
  if(parts.length >= 2) {
    return (Array.from(parts[0])[0] + Array.from(parts[1])[0]).toUpperCase();
  }
  return Array.from(clean)[0].toUpperCase();
}

function isDialogMutedNow(dialog) {
  const muteUntil = dialog?.notify_settings?.mute_until;
  if(!muteUntil) {
    return false;
  }
  return muteUntil > Math.floor(Date.now() / 1000);
}

function rowsEqual(a, b) {
  if(a === b) return true;
  if(!a || !b) return false;
  return a.peerId === b.peerId &&
    a.isArchive === b.isArchive &&
    a.title === b.title &&
    a.subtitle === b.subtitle &&
    a.time === b.time &&
    a.unread === b.unread &&
    a.isMuted === b.isMuted &&
    a.isPinned === b.isPinned &&
    a.avatarColor === b.avatarColor &&
    a.isForum === b.isForum &&
    a.isSaved === b.isSaved &&
    a.avatarDataUrl === b.avatarDataUrl &&
    a.initials === b.initials;
}

/**
 * Incrementally reconciles live `dialogsStore` + `peersStore` records against the
 * preloaded cached rows, preserving unchanged object references and cached avatar
 * thumbnails so Vue Vapor patches only the rows/fields that actually changed.
 */
export function reconcileColdVaporRows(currentRows, liveDialogs, {
  resolvePeer = getPeer,
  myPeerId = rootScope.myId,
  maxRows = MAX_VAPOR_COLD_ROWS
} = {}) {
  if(!Array.isArray(liveDialogs) || !liveDialogs.length) {
    return {rows: currentRows, changedCount: 0, changed: false};
  }

  const byPeerId = new Map();
  let archiveRow = null;
  for(const row of currentRows || []) {
    if(row.isArchive) {
      archiveRow = row;
    } else if(row.peerId) {
      byPeerId.set(String(row.peerId), row);
    }
  }

  const nextRows = [];
  if(archiveRow) {
    nextRows.push(archiveRow);
  }

  let changedCount = 0;
  const sliceLimit = Math.max(1, maxRows - nextRows.length);
  for(const dialog of liveDialogs.slice(0, sliceLimit)) {
    const peerId = dialog?.peerId;
    if(!peerId) {
      continue;
    }
    const key = String(peerId);
    const prev = byPeerId.get(key);
    const peer = resolvePeer(peerId);
    const isSaved = Boolean(prev?.isSaved || (myPeerId && String(myPeerId) === key));
    const title = isSaved ?
      (prev?.title || 'Saved Messages') :
      formatPeerDisplayName(peer, prev?.title);
    if(!title) {
      continue;
    }
    const unreadNum = Number(dialog.unread_count) || 0;
    const unread = unreadNum > 0 ? String(unreadNum) : (backend.model.dialog.isUnreadMark(dialog) ? ' ' : '');
    const isMuted = dialog.notify_settings ? isDialogMutedNow(dialog) : Boolean(prev?.isMuted);
    const isPinned = backend.model.dialog.isPinned(dialog);
    const isForum = Boolean(backend.model.peer.isForum(peer) || prev?.isForum);
    const candidate = {
      peerId: key,
      isArchive: false,
      title,
      subtitle: prev?.subtitle || '',
      time: prev?.time || '',
      unread: unread.trim(),
      isMuted,
      isPinned,
      avatarColor: prev?.avatarColor || '',
      isForum,
      isSaved,
      avatarDataUrl: prev?.avatarDataUrl || '',
      initials: isSaved ? '' : (prev?.initials || getPeerInitials(title))
    };

    if(prev && rowsEqual(prev, candidate)) {
      nextRows.push(prev);
    } else {
      nextRows.push(candidate);
      changedCount++;
    }
  }

  if(!nextRows.length) {
    return {rows: currentRows, changedCount: 0, changed: false};
  }

  const orderChanged = nextRows.length !== (currentRows?.length || 0) ||
    nextRows.some((row, idx) => row !== currentRows[idx]);
  if(!orderChanged) {
    return {rows: currentRows, changedCount: 0, changed: false};
  }

  return {
    rows: nextRows,
    changedCount: Math.max(changedCount, 1),
    changed: true
  };
}

export function unmountColdStartVaporUpdater() {
  if(!activeHost) {
    return false;
  }
  const host = activeHost;
  activeHost = null;
  host.dispose();
  return true;
}

/**
 * Hydrates an existing static `#ugram-cold-shell` with a lightweight Pure Vue Vapor
 * component so incoming IndexedDB (`localCacheHydrator`) and MTProto dialog/peer
 * updates patch only changed rows incrementally while `bootstrapIm` finishes loading.
 */
export function mountColdStartVaporUpdater({
  accountNumber = getCurrentAccount(),
  shellEl = typeof document !== 'undefined' ? document.getElementById('ugram-cold-shell') : null,
  initialSnapshot = null
} = {}) {
  if(activeHost || !shellEl) {
    return activeHost;
  }

  const snap = initialSnapshot || readColdStartSnapshot({accountNumber});
  const isRealDomShell = Boolean(
    shellEl.getAttribute('data-ugram-real-dom') === '1' ||
    shellEl.querySelector?.('[data-ugram-real-dom="1"]')
  );

  // When `#ugram-cold-shell` holds a pixel-identical real-DOM snapshot, keep it intact
  // and patch unread badges/muted state in place rather than replacing it with a simplified tree.
  if(isRealDomShell) {
    shellEl.dataset.ugramColdStage = 'real-dom';
    const metrics = typeof window !== 'undefined' ?
      (window.__ugramColdBootMetrics || (window.__ugramColdBootMetrics = {})) :
      {};
    metrics.vaporPatchCount = metrics.vaporPatchCount || 0;
    metrics.vaporPatchedRows = metrics.vaporPatchedRows || 0;

    let syncScheduled = false;
    let disposed = false;

    const patchRealDomRows = () => {
      syncScheduled = false;
      if(disposed) {
        return;
      }
      const liveDialogs = getFolderDialogs(FOLDER_ID_ALL);
      if(!liveDialogs || !liveDialogs.length) {
        return;
      }
      let patched = 0;
      for(const dialog of liveDialogs.slice(0, MAX_VAPOR_COLD_ROWS)) {
        const peerId = dialog?.peerId;
        if(!peerId) {
          continue;
        }
        const row = shellEl.querySelector(`.chatlist-chat[data-peer-id="${String(peerId)}"]`);
        if(!row) {
          continue;
        }
        const muted = dialog.notify_settings ? isDialogMutedNow(dialog) : row.classList.contains('is-muted');
        if(row.classList.contains('is-muted') !== muted) {
          row.classList.toggle('is-muted', muted);
          patched++;
        }
        const badgeEl = row.querySelector('.dialog-subtitle-badge-unread');
        if(badgeEl) {
          const unreadNum = Number(dialog.unread_count) || 0;
          const nextText = unreadNum > 0 ? String(unreadNum) : '';
          if(badgeEl.textContent !== nextText) {
            badgeEl.textContent = nextText;
            badgeEl.classList.toggle('is-badge-empty', !unreadNum && !backend.model.dialog.isUnreadMark(dialog));
            patched++;
          }
        }
      }
      if(patched > 0) {
        metrics.vaporPatchCount = (metrics.vaporPatchCount || 0) + 1;
        metrics.vaporPatchedRows = (metrics.vaporPatchedRows || 0) + patched;
      }
    };

    const scheduleSync = () => {
      if(disposed || syncScheduled) {
        return;
      }
      syncScheduled = true;
      queueMicrotask(patchRealDomRows);
    };

    const unsubDialogs = dialogsStore.source.subscribe(scheduleSync);
    const unsubPeers = peersSource.subscribe(scheduleSync);
    patchRealDomRows();

    const dispose = () => {
      if(disposed) {
        return;
      }
      disposed = true;
      unsubDialogs?.();
      unsubPeers?.();
    };

    setColdStartDismissHook(() => {
      unmountColdStartVaporUpdater();
    });

    activeHost = {
      state: null,
      applyIncrementalSync: patchRealDomRows,
      dispose
    };
    return activeHost;
  }

  const initialData = snap?.data;
  if(!initialData || !Array.isArray(initialData.rows) || !initialData.rows.length) {
    return null;
  }

  const activeFolder = initialData.folders?.find((f) => f.isActive);
  const state = reactive({
    searchPlaceholder: initialData.searchPlaceholder || 'Search',
    folders: (initialData.folders || []).map((f) => ({...f})),
    rows: initialData.rows.map((r) => ({...r})),
    selectedPeerId: typeof window !== 'undefined' ? window.__ugramPendingColdPeerId : undefined,
    selectedFolderId: typeof window !== 'undefined' && window.__ugramPendingColdFolderId !== undefined ?
      window.__ugramPendingColdFolderId :
      (activeFolder ? activeFolder.id : FOLDER_ID_ALL)
  });

  // Preserve exact scroll offset across static HTML -> Vue Vapor takeover.
  const prevScrollTop = shellEl.querySelector('.ugram-cold-list')?.scrollTop || 0;

  const vaporRoot = document.createElement('div');
  vaporRoot.style.display = 'contents';
  vaporRoot.dataset.ugramColdVapor = '1';

  const mountHandle = mountVueRegion({
    component: ColdChatlistVapor,
    mode: VueRegionMode.PURE_VAPOR,
    target: vaporRoot,
    props: {
      state,
      onSelectPeer(peerId) {
        state.selectedPeerId = peerId;
        if(typeof window !== 'undefined') {
          window.__ugramPendingColdPeerId = peerId;
        }
      },
      onSelectFolder(folderId) {
        state.selectedFolderId = folderId;
        if(typeof window !== 'undefined') {
          window.__ugramPendingColdFolderId = folderId;
        }
      }
    }
  });

  // Atomically swap static innerHTML for the live Vue Vapor tree in one DOM op.
  shellEl.replaceChildren(vaporRoot);
  shellEl.dataset.ugramColdStage = 'vapor';
  if(prevScrollTop > 0) {
    const listEl = shellEl.querySelector('.ugram-cold-list');
    if(listEl) {
      listEl.scrollTop = prevScrollTop;
    }
  }

  const metrics = typeof window !== 'undefined' ?
    (window.__ugramColdBootMetrics || (window.__ugramColdBootMetrics = {})) :
    {};
  metrics.vaporMountMs = Math.round(performance.now());
  metrics.vaporPatchCount = metrics.vaporPatchCount || 0;
  metrics.vaporPatchedRows = metrics.vaporPatchedRows || 0;

  let syncScheduled = false;
  let disposed = false;

  const applyIncrementalSync = () => {
    syncScheduled = false;
    if(disposed) {
      return;
    }
    const liveDialogs = getFolderDialogs(FOLDER_ID_ALL);
    if(!liveDialogs || !liveDialogs.length) {
      return;
    }
    const {rows, changedCount, changed} = reconcileColdVaporRows(state.rows, liveDialogs);
    if(changed) {
      state.rows = rows;
      metrics.vaporPatchCount = (metrics.vaporPatchCount || 0) + 1;
      metrics.vaporPatchedRows = (metrics.vaporPatchedRows || 0) + changedCount;
    }
  };

  const scheduleSync = () => {
    if(disposed || syncScheduled) {
      return;
    }
    syncScheduled = true;
    queueMicrotask(applyIncrementalSync);
  };

  const unsubDialogs = dialogsStore.source.subscribe(scheduleSync);
  const unsubPeers = peersSource.subscribe(scheduleSync);
  applyIncrementalSync();

  const dispose = () => {
    if(disposed) {
      return;
    }
    disposed = true;
    unsubDialogs?.();
    unsubPeers?.();
    mountHandle?.unmount();
    vaporRoot.remove();
  };

  setColdStartDismissHook(() => {
    unmountColdStartVaporUpdater();
  });

  activeHost = {
    state,
    applyIncrementalSync,
    dispose
  };
  return activeHost;
}
