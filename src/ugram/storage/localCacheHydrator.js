import {DEFAULT_LOCAL_CACHE_LIMITS, getLocalCacheDb} from '@/ugram/storage/localCacheDb';

const IDLE_FLUSH_TIMEOUT_MS = 1500;
const FALLBACK_DEBOUNCE_MS = 80;
const PRUNE_WRITE_THRESHOLD = 40;

const pendingQueues = new Map();

function scheduleIdle(callback) {
  if(typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(() => callback(), {timeout: IDLE_FLUSH_TIMEOUT_MS});
    return () => {
      if(typeof cancelIdleCallback === 'function') {
        cancelIdleCallback(id);
      }
    };
  }
  const id = setTimeout(() => callback(), FALLBACK_DEBOUNCE_MS);
  return () => clearTimeout(id);
}

function extractDialogIndexKey(dialog) {
  if(!dialog || typeof dialog !== 'object') {
    return 0;
  }
  const folderId = dialog.folder_id ?? 0;
  const folderKey = `index_${folderId}`;
  if(typeof dialog[folderKey] === 'number') {
    return dialog[folderKey];
  }
  if(typeof dialog.index_0 === 'number') {
    return dialog.index_0;
  }
  if(typeof dialog.topMessage?.date === 'number') {
    return dialog.topMessage.date;
  }
  return 0;
}

function getOrCreateQueue(accountNumber, customDb) {
  const key = customDb ? customDb : `account:${accountNumber}`;
  let queue = pendingQueues.get(key);
  if(!queue) {
    queue = {
      accountNumber,
      db: customDb || null,
      dialogs: new Map(),
      deletedDialogs: new Set(),
      peers: new Map(),
      messages: new Map(),
      cancelScheduled: null,
      writesSincePrune: 0,
      flushing: null
    };
    pendingQueues.set(key, queue);
  }
  return queue;
}

async function flushQueue(queue) {
  if(queue.cancelScheduled) {
    queue.cancelScheduled();
    queue.cancelScheduled = null;
  }

  const dialogs = Array.from(queue.dialogs.values());
  const deletedDialogs = Array.from(queue.deletedDialogs.values());
  const peers = Array.from(queue.peers.values());
  const messages = Array.from(queue.messages.values());

  queue.dialogs.clear();
  queue.deletedDialogs.clear();
  queue.peers.clear();
  queue.messages.clear();

  if(!dialogs.length && !deletedDialogs.length && !peers.length && !messages.length) {
    return {flushed: false, dialogs: 0, peers: 0, messages: 0, deletedDialogs: 0};
  }

  try {
    const db = queue.db || getLocalCacheDb(queue.accountNumber);
    await db.ensureSchemaVersion();

    const ops = [];
    if(peers.length) {
      ops.push(db.putMany('peers', peers));
    }
    if(dialogs.length) {
      ops.push(db.putMany('dialogs', dialogs));
    }
    if(messages.length) {
      ops.push(db.putMany('messages', messages));
    }
    if(deletedDialogs.length) {
      ops.push(Promise.all(deletedDialogs.map((peerId) => db.delete('dialogs', peerId))));
    }
    await Promise.all(ops);

    queue.writesSincePrune += dialogs.length + peers.length + messages.length;
    if(queue.writesSincePrune >= PRUNE_WRITE_THRESHOLD) {
      queue.writesSincePrune = 0;
      await db.prune();
    }

    return {
      flushed: true,
      dialogs: dialogs.length,
      peers: peers.length,
      messages: messages.length,
      deletedDialogs: deletedDialogs.length
    };
  } catch(error) {
    return {flushed: false, dialogs: 0, peers: 0, messages: 0, deletedDialogs: 0, error};
  }
}

function scheduleQueueFlush(queue) {
  if(queue.cancelScheduled) {
    return;
  }
  queue.cancelScheduled = scheduleIdle(() => {
    queue.cancelScheduled = null;
    const promise = flushQueue(queue);
    queue.flushing = promise;
    promise.finally(() => {
      if(queue.flushing === promise) {
        queue.flushing = null;
      }
      if(queue.dialogs.size || queue.peers.size || queue.messages.size || queue.deletedDialogs.size) {
        scheduleQueueFlush(queue);
      }
    });
  });
}

/**
 * Loads persisted peers + top dialogs from localCacheDb into peersStore and
 * dialogsStore immediately on cold start (before MTProto finishes connecting).
 * Live data already present in the stores is never overwritten by older cache.
 */
export async function hydrateColdStart({
  accountNumber = 1,
  peersStore,
  dialogsStore,
  db: customDb,
  limit = DEFAULT_LOCAL_CACHE_LIMITS.maxDialogs
} = {}) {
  try {
    const db = customDb || getLocalCacheDb(accountNumber);
    const schemaStatus = await db.ensureSchemaVersion();
    if(schemaStatus.reset) {
      return {hydrated: false, peersCount: 0, dialogsCount: 0, reset: true};
    }

    const [peerRows, dialogRows] = await Promise.all([
      db.getAll('peers'),
      db.query('dialogs', {orderBy: 'index_key', direction: 'desc', limit})
    ]);

    let peersCount = 0;
    if(peersStore && typeof peersStore.reconcilePeers === 'function' && peerRows.length) {
      const nextPeers = {};
      for(const row of peerRows) {
        if(!row || row.payload === undefined) {
          continue;
        }
        const existing = typeof peersStore.getPeer === 'function' ? peersStore.getPeer(row.peer_id) : undefined;
        if(existing === undefined) {
          nextPeers[row.peer_id] = row.payload;
          ++peersCount;
        }
      }
      if(peersCount > 0) {
        peersStore.reconcilePeers(nextPeers);
      }
    }

    let dialogsCount = 0;
    if(dialogsStore && typeof dialogsStore.reconcileDialogs === 'function' && dialogRows.length) {
      const nextDialogs = {};
      for(const row of dialogRows) {
        if(!row || row.payload === undefined) {
          continue;
        }
        const existing = typeof dialogsStore.getDialog === 'function' ? dialogsStore.getDialog(row.peer_id) : undefined;
        if(existing === undefined) {
          nextDialogs[row.peer_id] = row.payload;
          ++dialogsCount;
        }
      }
      if(dialogsCount > 0) {
        dialogsStore.reconcileDialogs(nextDialogs);
      }
    }

    return {
      hydrated: peersCount > 0 || dialogsCount > 0,
      peersCount,
      dialogsCount
    };
  } catch(error) {
    return {
      hydrated: false,
      peersCount: 0,
      dialogsCount: 0,
      error
    };
  }
}

/**
 * Schedules a non-blocking background persistence of dialogs and optional peers.
 * Rapid calls coalesce into a single idle-scheduled IndexedDB transaction.
 */
export function persistDialogSnapshot({
  accountNumber = 1,
  dialogs,
  peers,
  db: customDb,
  immediate = false
} = {}) {
  const queue = getOrCreateQueue(accountNumber, customDb);
  const now = Date.now();

  if(dialogs) {
    const list = Array.isArray(dialogs) ?
      dialogs :
      (dialogs.peerId !== undefined ? [dialogs] : Object.values(dialogs));
    for(const dialog of list) {
      if(!dialog || dialog.peerId === undefined || dialog.peerId === null) {
        continue;
      }
      const peerId = String(dialog.peerId);
      queue.deletedDialogs.delete(peerId);
      queue.dialogs.set(peerId, {
        folder_id: dialog.folder_id ?? 0,
        peer_id: peerId,
        index_key: extractDialogIndexKey(dialog),
        updated_at: now,
        payload: dialog
      });
    }
  }

  if(peers) {
    if(Array.isArray(peers)) {
      for(const entry of peers) {
        if(!entry) continue;
        const peerId = entry.peerId ?? entry.peer_id ?? entry.id;
        const payload = entry.payload ?? entry;
        if(peerId === undefined || peerId === null) continue;
        queue.peers.set(String(peerId), {
          peer_id: String(peerId),
          updated_at: now,
          payload
        });
      }
    } else if(typeof peers === 'object') {
      for(const [peerId, peer] of Object.entries(peers)) {
        if(!peer) continue;
        queue.peers.set(String(peerId), {
          peer_id: String(peerId),
          updated_at: now,
          payload: peer
        });
      }
    }
  }

  if(immediate) {
    return flushQueue(queue);
  }

  scheduleQueueFlush(queue);
  return undefined;
}

/**
 * Schedules a non-blocking background persistence of recent messages for a chat.
 */
export function persistMessagesSnapshot({
  accountNumber = 1,
  peerId,
  messages,
  db: customDb,
  immediate = false,
  maxMessagesPerChat = DEFAULT_LOCAL_CACHE_LIMITS.maxMessagesPerChat
} = {}) {
  if(peerId === undefined || peerId === null || !Array.isArray(messages) || !messages.length) {
    return immediate ? Promise.resolve({flushed: false, dialogs: 0, peers: 0, messages: 0, deletedDialogs: 0}) : undefined;
  }

  const queue = getOrCreateQueue(accountNumber, customDb);
  const now = Date.now();
  const peerKey = String(peerId);

  const sorted = messages
    .filter((msg) => msg && (msg.mid !== undefined || msg.id !== undefined))
    .slice()
    .sort((a, b) => ((b.date || 0) - (a.date || 0)) || (Number(b.mid ?? b.id) - Number(a.mid ?? a.id)))
    .slice(0, maxMessagesPerChat);

  for(const msg of sorted) {
    const mid = msg.mid ?? msg.id;
    const key = `${peerKey}:${mid}`;
    queue.messages.set(key, {
      key,
      peer_id: peerKey,
      mid: Number.isNaN(Number(mid)) ? mid : Number(mid),
      date: msg.date || 0,
      updated_at: now,
      payload: msg
    });
  }

  if(immediate) {
    return flushQueue(queue);
  }

  scheduleQueueFlush(queue);
  return undefined;
}

/**
 * Removes a dropped/deleted dialog from the local persistent cache in the background.
 */
export function deleteDialogSnapshot({
  accountNumber = 1,
  peerId,
  db: customDb,
  immediate = false
} = {}) {
  if(peerId === undefined || peerId === null) {
    return immediate ? Promise.resolve({flushed: false, dialogs: 0, peers: 0, messages: 0, deletedDialogs: 0}) : undefined;
  }
  const queue = getOrCreateQueue(accountNumber, customDb);
  const peerKey = String(peerId);
  queue.dialogs.delete(peerKey);
  queue.deletedDialogs.add(peerKey);

  if(immediate) {
    return flushQueue(queue);
  }

  scheduleQueueFlush(queue);
  return undefined;
}

/**
 * Reads cached recent messages for a peer, newest first.
 */
export async function readCachedMessages({
  accountNumber = 1,
  peerId,
  limit = DEFAULT_LOCAL_CACHE_LIMITS.maxMessagesPerChat,
  db: customDb
} = {}) {
  if(peerId === undefined || peerId === null) {
    return [];
  }
  try {
    const db = customDb || getLocalCacheDb(accountNumber);
    await db.ensureSchemaVersion();
    const rows = await db.query('messages', {
      where: {peer_id: String(peerId)},
      orderBy: ['date', 'mid'],
      direction: 'desc',
      limit
    });
    return rows.map((row) => row.payload).filter(Boolean);
  } catch(_error) {
    return [];
  }
}

/**
 * Flushes any queued background writes for an account or custom db instance.
 */
export async function flushPendingSnapshots(accountNumber = 1, customDb) {
  const key = customDb ? customDb : `account:${accountNumber}`;
  const queue = pendingQueues.get(key);
  if(!queue) {
    return {flushed: false, dialogs: 0, peers: 0, messages: 0, deletedDialogs: 0};
  }
  if(queue.flushing) {
    await queue.flushing;
  }
  return flushQueue(queue);
}

/**
 * Clears all local cache data for an account (e.g., on auth change or reset).
 */
export async function clearAccountLocalCache(accountNumber = 1, customDb) {
  const key = customDb ? customDb : `account:${accountNumber}`;
  const queue = pendingQueues.get(key);
  if(queue) {
    if(queue.cancelScheduled) {
      queue.cancelScheduled();
      queue.cancelScheduled = null;
    }
    queue.dialogs.clear();
    queue.deletedDialogs.clear();
    queue.peers.clear();
    queue.messages.clear();
  }
  try {
    const db = customDb || getLocalCacheDb(accountNumber);
    await db.clear();
    return true;
  } catch(_error) {
    return false;
  }
}
