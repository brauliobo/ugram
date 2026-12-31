import {scheduleIdle} from '@helpers/schedulers';
import {
  DEFAULT_LOCAL_CACHE_LIMITS,
  getLocalCacheDb
} from '@/ugram/storage/localCacheDb';
import {
  postToWorker,
  resetLocalCacheWorker,
  runWorkerOrDirectRpc,
  setLocalCacheWorkerFactory
} from '@/ugram/storage/localCacheWorkerClient';

export {resetLocalCacheWorker, setLocalCacheWorkerFactory};

export const LOCAL_CACHE_HYDRATOR_DEFAULTS = {
  coalesceDebounceMs: 3000,
  maxCoalesceWaitMs: 10000,
  idleTimeoutMs: 1500,
  pruneMinIntervalMs: 300000,
  pruneWriteThreshold: 100,
  workerRpcTimeoutMs: 15000,
  coldStartInitialDialogs: 24,
  idleReconcileChunkSize: 250
};

const pendingQueues = new Map();
const protectedPeersByAccount = new Map();

function scheduleAfterIdle(callback) {
  if(typeof requestIdleCallback === 'function') {
    return scheduleIdle(callback, LOCAL_CACHE_HYDRATOR_DEFAULTS.idleTimeoutMs);
  }
  callback();
  return null;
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

function computeDialogSignature(dialog, indexKey) {
  const pFlags = dialog.pFlags;
  const topMsg = dialog.topMessage;
  const draft = dialog.draft;
  const extraIndexes = [];
  for(const key in dialog) {
    if(key.startsWith('index_') && typeof dialog[key] === 'number') {
      extraIndexes.push(`${key}=${dialog[key]}`);
    }
  }
  extraIndexes.sort();
  return `${dialog.folder_id ?? 0}|${indexKey}|${extraIndexes.join(',')}|${dialog.top_message ?? 0}|${dialog.unread_count ?? 0}|${dialog.read_inbox_max_id ?? 0}|${dialog.read_outbox_max_id ?? 0}|${dialog.unread_mentions_count ?? 0}|${dialog.unread_reactions_count ?? 0}|${pFlags?.pinned ? 1 : 0}|${pFlags?.unread_mark ? 1 : 0}|${draft?.date ?? 0}|${draft?.message?.length ?? 0}|${topMsg?.mid ?? topMsg?.id ?? 0}|${topMsg?.date ?? 0}|${topMsg?.edit_date ?? 0}|${topMsg?.message?.length ?? 0}`;
}

function computePeerSignature(peer) {
  const pFlags = peer.pFlags;
  return `${peer._ ?? ''}|${peer.access_hash ?? ''}|${peer.first_name ?? ''}|${peer.last_name ?? ''}|${peer.title ?? ''}|${peer.username ?? ''}|${peer.photo?.photo_id ?? ''}|${peer.status?._ ?? ''}|${peer.status?.was_online ?? ''}|${peer.participants_count ?? ''}|${pFlags?.verified ? 1 : 0}|${pFlags?.premium ? 1 : 0}`;
}

function computeMessageSignature(msg) {
  // Intentionally omit volatile views/forwards counters so active channel view ticks
  // do not trigger continuous multiEntry `by_token` re-indexing and LevelDB compaction spikes.
  return `${msg.date ?? 0}|${msg.edit_date ?? 0}|${msg.message?.length ?? 0}|${msg.reactions?.results?.length ?? 0}|${msg.media?._ ?? ''}`;
}

function computeFullPeerSignature(fullPeer) {
  return `${fullPeer._ ?? ''}|${fullPeer.about ?? ''}|${fullPeer.pinned_msg_id ?? 0}|${fullPeer.participants_count ?? 0}|${fullPeer.admins_count ?? 0}|${fullPeer.kicked_count ?? 0}|${fullPeer.banned_count ?? 0}|${fullPeer.folder_id ?? 0}|${fullPeer.chat_photo?.id ?? fullPeer.profile_photo?.id ?? ''}|${fullPeer.notify_settings?.mute_until ?? 0}|${fullPeer.notify_settings?.silent ? 1 : 0}|${fullPeer.read_inbox_max_id ?? 0}|${fullPeer.read_outbox_max_id ?? 0}|${fullPeer.unread_count ?? 0}`;
}

function computeForumTopicSignature(topic) {
  return `${topic.id ?? ''}|${topic.title ?? ''}|${topic.icon_emoji_id ?? ''}|${topic.icon_color ?? ''}|${topic.top_message ?? 0}|${topic.unread_count ?? 0}|${topic.read_inbox_max_id ?? 0}|${topic.read_outbox_max_id ?? 0}|${topic.unread_mentions_count ?? 0}|${topic.unread_reactions_count ?? 0}|${topic.date ?? 0}|${topic.pFlags?.pinned ? 1 : 0}|${topic.pFlags?.closed ? 1 : 0}`;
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
      fullPeers: new Map(),
      forumTopics: new Map(),
      lastDialogSignatures: new Map(),
      lastPeerSignatures: new Map(),
      lastMessageSignatures: new Map(),
      lastFullPeerSignatures: new Map(),
      lastForumTopicSignatures: new Map(),
      debounceTimer: null,
      maxWaitTimer: null,
      cancelIdle: null,
      writesSincePrune: 0,
      lastPruneAt: 0,
      flushing: null
    };
    pendingQueues.set(key, queue);
  }
  return queue;
}

function findPendingQueuesForRead(accountNumber, customDb) {
  if(customDb) {
    const queue = pendingQueues.get(customDb);
    return queue ? [queue] : [];
  }
  const matched = [];
  let defaultDb;
  for(const queue of pendingQueues.values()) {
    if(queue.accountNumber !== accountNumber) {
      continue;
    }
    if(!queue.db) {
      matched.push(queue);
    } else {
      if(defaultDb === undefined) {
        try {
          defaultDb = getLocalCacheDb(accountNumber);
        } catch(_err) {
          defaultDb = null;
        }
      }
      if(defaultDb && queue.db === defaultDb) {
        matched.push(queue);
      }
    }
  }
  return matched;
}

function clearQueueTimers(queue) {
  if(queue.debounceTimer !== null) {
    clearTimeout(queue.debounceTimer);
    queue.debounceTimer = null;
  }
  if(queue.maxWaitTimer !== null) {
    clearTimeout(queue.maxWaitTimer);
    queue.maxWaitTimer = null;
  }
  if(queue.cancelIdle) {
    queue.cancelIdle();
    queue.cancelIdle = null;
  }
}

function shouldRunPrune(queue, writeCount, now = Date.now()) {
  queue.writesSincePrune += writeCount;
  if(queue.writesSincePrune < LOCAL_CACHE_HYDRATOR_DEFAULTS.pruneWriteThreshold) {
    return false;
  }
  if(queue.lastPruneAt && (now - queue.lastPruneAt) < LOCAL_CACHE_HYDRATOR_DEFAULTS.pruneMinIntervalMs) {
    return false;
  }
  queue.writesSincePrune = 0;
  queue.lastPruneAt = now;
  return true;
}

async function flushQueueDirect(queue, {
  dialogs,
  deletedDialogs,
  peers,
  messages,
  fullPeers = [],
  forumTopics = [],
  shouldPrune
}) {
  const db = queue.db || getLocalCacheDb(queue.accountNumber);
  await db.ensureSchemaVersion();

  await db.writeBatch({
    peers,
    dialogs,
    messages,
    fullPeers,
    forumTopics,
    deletedDialogs
  });

  if(shouldPrune) {
    await db.prune();
  }

  return {
    flushed: true,
    dialogs: dialogs.length,
    peers: peers.length,
    messages: messages.length,
    fullPeers: fullPeers.length,
    forumTopics: forumTopics.length,
    deletedDialogs: deletedDialogs.length,
    offloaded: false
  };
}

async function flushQueue(queue) {
  clearQueueTimers(queue);

  const dialogs = Array.from(queue.dialogs.values());
  const deletedDialogs = Array.from(queue.deletedDialogs.values());
  const peers = Array.from(queue.peers.values());
  const messages = Array.from(queue.messages.values());
  const fullPeers = Array.from(queue.fullPeers.values());
  const forumTopics = Array.from(queue.forumTopics.values());

  queue.dialogs.clear();
  queue.deletedDialogs.clear();
  queue.peers.clear();
  queue.messages.clear();
  queue.fullPeers.clear();
  queue.forumTopics.clear();

  if(
    !dialogs.length &&
    !deletedDialogs.length &&
    !peers.length &&
    !messages.length &&
    !fullPeers.length &&
    !forumTopics.length
  ) {
    return {
      flushed: false,
      dialogs: 0,
      peers: 0,
      messages: 0,
      fullPeers: 0,
      forumTopics: 0,
      deletedDialogs: 0
    };
  }

  const writeCount = dialogs.length + peers.length + messages.length + fullPeers.length + forumTopics.length;
  const shouldPrune = shouldRunPrune(queue, writeCount);
  const protectedSet = protectedPeersByAccount.get(queue.accountNumber);
  const batch = {
    dialogs,
    deletedDialogs,
    peers,
    messages,
    fullPeers,
    forumTopics,
    shouldPrune,
    protectedPeerIds: protectedSet ? Array.from(protectedSet) : undefined
  };

  try {
    // Offload to dedicated background Worker whenever no customDb is injected
    if(!queue.db) {
      const workerPromise = postToWorker(
        'flush',
        queue.accountNumber,
        batch,
        LOCAL_CACHE_HYDRATOR_DEFAULTS.workerRpcTimeoutMs
      );
      if(workerPromise) {
        try {
          const result = await workerPromise;
          return Object.assign({}, result, {offloaded: true});
        } catch(_workerErr) {
          // Graceful fallback to direct LocalCacheDb
        }
      }
    }

    return await flushQueueDirect(queue, batch);
  } catch(error) {
    return {
      flushed: false,
      dialogs: 0,
      peers: 0,
      messages: 0,
      fullPeers: 0,
      forumTopics: 0,
      deletedDialogs: 0,
      error
    };
  }
}

function triggerScheduledFlush(queue) {
  clearQueueTimers(queue);
  const run = () => {
    queue.cancelIdle = null;
    if(queue.flushing) {
      return;
    }
    const promise = flushQueue(queue);
    queue.flushing = promise;
    promise.finally(() => {
      if(queue.flushing === promise) {
        queue.flushing = null;
      }
      if(
        queue.dialogs.size ||
        queue.peers.size ||
        queue.messages.size ||
        queue.fullPeers.size ||
        queue.forumTopics.size ||
        queue.deletedDialogs.size
      ) {
        scheduleQueueFlush(queue);
      }
    });
  };
  queue.cancelIdle = scheduleAfterIdle(run);
}

function scheduleQueueFlush(queue) {
  if(queue.debounceTimer !== null) {
    clearTimeout(queue.debounceTimer);
  }
  queue.debounceTimer = setTimeout(() => {
    queue.debounceTimer = null;
    triggerScheduledFlush(queue);
  }, LOCAL_CACHE_HYDRATOR_DEFAULTS.coalesceDebounceMs);

  if(queue.maxWaitTimer === null) {
    queue.maxWaitTimer = setTimeout(() => {
      queue.maxWaitTimer = null;
      triggerScheduledFlush(queue);
    }, LOCAL_CACHE_HYDRATOR_DEFAULTS.maxCoalesceWaitMs);
  }
}

function extractReferencedPeerIds(dialogRows) {
  const ids = new Set();
  for(const row of dialogRows) {
    if(!row) continue;
    if(row.peer_id !== undefined && row.peer_id !== null) {
      ids.add(String(row.peer_id));
    }
    const topMsg = row.payload?.topMessage;
    if(topMsg) {
      if(topMsg.fromId !== undefined && topMsg.fromId !== null) {
        ids.add(String(topMsg.fromId));
      }
      if(topMsg.peerId !== undefined && topMsg.peerId !== null) {
        ids.add(String(topMsg.peerId));
      }
    }
  }
  return Array.from(ids);
}

function reconcileMissingRows(store, rows, getExistingMethod, applyMethod) {
  if(!store || typeof store[applyMethod] !== 'function' || !rows.length) {
    return 0;
  }
  const batch = {};
  let count = 0;
  const hasGetter = typeof store[getExistingMethod] === 'function';
  for(const row of rows) {
    if(!row || row.payload === undefined) {
      continue;
    }
    const existing = hasGetter ? store[getExistingMethod](row.peer_id) : undefined;
    if(existing === undefined) {
      batch[row.peer_id] = row.payload;
      ++count;
    }
  }
  if(count > 0) {
    store[applyMethod](batch);
  }
  return count;
}

function reconcileMissingPeers(peersStore, peerRows) {
  return reconcileMissingRows(peersStore, peerRows, 'getPeer', 'reconcilePeers');
}

function reconcileMissingDialogs(dialogsStore, dialogRows) {
  return reconcileMissingRows(dialogsStore, dialogRows, 'getDialog', 'reconcileDialogs');
}

/**
 * Loads top persisted dialogs (via by_index_key cursor) and their referenced peers
 * into peersStore and dialogsStore immediately on cold start, deferring remaining
 * dialogs/peers to idle time so first paint is never blocked by full-table scans.
 * Live data already present in the stores is never overwritten by older cache.
 */
export async function hydrateColdStart({
  accountNumber = 1,
  peersStore,
  dialogsStore,
  db: customDb,
  limit = DEFAULT_LOCAL_CACHE_LIMITS.maxDialogs,
  initialLimit = LOCAL_CACHE_HYDRATOR_DEFAULTS.coldStartInitialDialogs
} = {}) {
  try {
    const db = customDb || getLocalCacheDb(accountNumber);
    const schemaStatus = await db.ensureSchemaVersion();
    if(schemaStatus.reset) {
      return {hydrated: false, peersCount: 0, dialogsCount: 0, reset: true};
    }

    const firstLimit = Math.min(limit, Math.max(1, initialLimit));
    const dialogRows = await db.query('dialogs', {
      orderBy: 'index_key',
      direction: 'desc',
      limit: firstLimit
    });

    const referencedPeerIds = extractReferencedPeerIds(dialogRows);
    const peerRows = referencedPeerIds.length ?
      await db.getMany('peers', referencedPeerIds) :
      [];

    const peersCount = reconcileMissingPeers(peersStore, peerRows);
    const dialogsCount = reconcileMissingDialogs(dialogsStore, dialogRows);

    const hasMoreDialogs = dialogRows.length >= firstLimit && limit > firstLimit;
    if(hasMoreDialogs || typeof requestIdleCallback === 'function') {
      const yieldIdle = () => new Promise((resolve) => scheduleAfterIdle(resolve));
      const reconcileChunked = async(rows, applyFn) => {
        const chunk = LOCAL_CACHE_HYDRATOR_DEFAULTS.idleReconcileChunkSize;
        for(let i = 0; i < rows.length; i += chunk) {
          applyFn(rows.slice(i, i + chunk));
          if(i + chunk < rows.length) await yieldIdle();
        }
      };
      const loadRemainder = async() => {
        try {
          const ops = [db.getAll('peers')];
          if(hasMoreDialogs) {
            ops.push(db.query('dialogs', {
              orderBy: 'index_key',
              direction: 'desc',
              offset: firstLimit,
              limit: limit - firstLimit
            }));
          }
          const [allPeerRows, restDialogRows] = await Promise.all(ops);
          if(allPeerRows?.length) {
            await reconcileChunked(allPeerRows, (slice) => reconcileMissingPeers(peersStore, slice));
          }
          if(restDialogRows?.length) {
            await reconcileChunked(restDialogRows, (slice) => reconcileMissingDialogs(dialogsStore, slice));
          }
        } catch(_err) {
          // Ignore errors if DB was closed before idle hydration ran
        }
      };
      scheduleIdle(() => {
        void loadRemainder();
      }, LOCAL_CACHE_HYDRATOR_DEFAULTS.idleTimeoutMs);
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
 * Rapid calls coalesce over a 1500ms trailing debounce window and offload to a
 * dedicated background Worker so neither the main thread nor MTProto worker blocks.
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
  let enqueuedAny = false;

  if(dialogs) {
    const list = Array.isArray(dialogs) ?
      dialogs :
      (dialogs.peerId !== undefined ? [dialogs] : Object.values(dialogs));
    for(const dialog of list) {
      if(!dialog || dialog.peerId === undefined || dialog.peerId === null) {
        continue;
      }
      const peerId = String(dialog.peerId);
      const indexKey = extractDialogIndexKey(dialog);
      const signature = computeDialogSignature(dialog, indexKey);
      if(!queue.deletedDialogs.has(peerId) && queue.lastDialogSignatures.get(peerId) === signature) {
        continue;
      }
      queue.lastDialogSignatures.set(peerId, signature);
      queue.deletedDialogs.delete(peerId);
      queue.dialogs.set(peerId, {
        folder_id: dialog.folder_id ?? 0,
        peer_id: peerId,
        index_key: indexKey,
        updated_at: now,
        payload: dialog
      });
      enqueuedAny = true;
    }
  }

  if(peers) {
    if(Array.isArray(peers)) {
      for(const entry of peers) {
        if(!entry) continue;
        const peerId = entry.peerId ?? entry.peer_id ?? entry.id;
        const payload = entry.payload ?? entry;
        if(peerId === undefined || peerId === null) continue;
        const key = String(peerId);
        const signature = computePeerSignature(payload);
        if(queue.lastPeerSignatures.get(key) === signature) {
          continue;
        }
        queue.lastPeerSignatures.set(key, signature);
        queue.peers.set(key, {
          peer_id: key,
          updated_at: now,
          payload
        });
        enqueuedAny = true;
      }
    } else if(typeof peers === 'object') {
      for(const [peerId, peer] of Object.entries(peers)) {
        if(!peer) continue;
        const key = String(peerId);
        const signature = computePeerSignature(peer);
        if(queue.lastPeerSignatures.get(key) === signature) {
          continue;
        }
        queue.lastPeerSignatures.set(key, signature);
        queue.peers.set(key, {
          peer_id: key,
          updated_at: now,
          payload: peer
        });
        enqueuedAny = true;
      }
    }
  }

  if(immediate) {
    return flushQueue(queue);
  }

  if(enqueuedAny) {
    scheduleQueueFlush(queue);
  }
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
  maxMessagesPerChat
} = {}) {
  if(peerId === undefined || peerId === null || !Array.isArray(messages) || !messages.length) {
    return immediate ? Promise.resolve({flushed: false, dialogs: 0, peers: 0, messages: 0, deletedDialogs: 0}) : undefined;
  }

  const queue = getOrCreateQueue(accountNumber, customDb);
  const now = Date.now();
  const peerKey = String(peerId);
  const effectiveMax = maxMessagesPerChat !== undefined ?
    maxMessagesPerChat :
    (isProtectedHistoryPeer(peerId, accountNumber) ? Infinity : DEFAULT_LOCAL_CACHE_LIMITS.maxMessagesPerChat);

  const sortedAll = messages
    .filter((msg) => msg && (msg.mid !== undefined || msg.id !== undefined))
    .slice()
    .sort((a, b) => ((b.date || 0) - (a.date || 0)) || (Number(b.mid ?? b.id) - Number(a.mid ?? a.id)));
  const sorted = Number.isFinite(effectiveMax) ? sortedAll.slice(0, effectiveMax) : sortedAll;

  let enqueuedAny = false;
  for(const msg of sorted) {
    const mid = msg.mid ?? msg.id;
    const key = `${peerKey}:${mid}`;
    const signature = computeMessageSignature(msg);
    if(queue.lastMessageSignatures.get(key) === signature) {
      continue;
    }
    queue.lastMessageSignatures.set(key, signature);
    queue.messages.set(key, {
      key,
      peer_id: peerKey,
      mid: Number.isNaN(Number(mid)) ? mid : Number(mid),
      date: msg.date || 0,
      updated_at: now,
      payload: msg
    });
    enqueuedAny = true;
  }

  if(immediate) {
    return flushQueue(queue);
  }

  if(enqueuedAny) {
    scheduleQueueFlush(queue);
  }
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
  queue.lastDialogSignatures.delete(peerKey);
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
  return readCachedMessagesPage({accountNumber, peerId, limit, db: customDb});
}

export async function readCachedMessagesPage({
  accountNumber = 1,
  peerId,
  threadId,
  offsetId = 0,
  limit = DEFAULT_LOCAL_CACHE_LIMITS.maxMessagesPerChat,
  db: customDb
} = {}) {
  if(peerId === undefined || peerId === null) {
    return [];
  }
  const params = {peerId, threadId, offsetId, limit};
  return runWorkerOrDirectRpc(
    'readCachedMessagesPage',
    accountNumber,
    params,
    customDb,
    (db) => db.readCachedMessagesPage(params),
    []
  );
}

export async function searchCachedMessages({
  accountNumber = 1,
  peerId,
  threadId,
  fromPeerId,
  inputFilter,
  savedReaction,
  query,
  minDate,
  maxDate,
  offsetId = 0,
  limit = 50,
  db: customDb
} = {}) {
  const params = {peerId, threadId, fromPeerId, inputFilter, savedReaction, query, minDate, maxDate, offsetId, limit};
  return runWorkerOrDirectRpc(
    'searchCachedMessages',
    accountNumber,
    params,
    customDb,
    (db) => db.searchCachedMessages(params),
    {messages: [], totalCount: 0, hasMore: false}
  );
}

export async function getCachedSearchCounters({
  accountNumber = 1,
  peerId,
  threadId,
  filters = [],
  db: customDb
} = {}) {
  const params = {peerId, threadId, filters};
  return runWorkerOrDirectRpc(
    'getCachedSearchCounters',
    accountNumber,
    params,
    customDb,
    (db) => db.getCachedSearchCounters(params),
    filters.map((filter) => ({_: 'messages.searchCounter', pFlags: {}, filter, count: 0}))
  );
}

function resolvePeerOptions(peerIdOrOptions, valueKey, valueArg, options = {}) {
  const isObj = peerIdOrOptions && typeof peerIdOrOptions === 'object';
  const src = isObj ? peerIdOrOptions : options;
  return {
    peerId: isObj ? peerIdOrOptions.peerId : peerIdOrOptions,
    value: valueKey ? (isObj ? peerIdOrOptions[valueKey] : valueArg) : undefined,
    accountNumber: src.accountNumber ?? 1,
    customDb: src.db,
    immediate: !!src.immediate
  };
}

export async function persistFullPeer(peerIdOrOptions, fullPeerArg, options = {}) {
  const {peerId, value: fullPeer, accountNumber, customDb, immediate} =
    resolvePeerOptions(peerIdOrOptions, 'fullPeer', fullPeerArg, options);
  if(peerId === undefined || peerId === null || !fullPeer) {
    return false;
  }
  const queue = getOrCreateQueue(accountNumber, customDb);
  const peerKey = String(peerId);
  const signature = computeFullPeerSignature(fullPeer);
  if(queue.lastFullPeerSignatures.get(peerKey) === signature) {
    return true;
  }
  queue.lastFullPeerSignatures.set(peerKey, signature);
  queue.fullPeers.set(peerKey, {peer_id: peerKey, updated_at: Date.now(), payload: fullPeer});
  if(immediate) {
    return !(await flushQueue(queue)).error;
  }
  scheduleQueueFlush(queue);
  return true;
}

export async function readFullPeer(peerIdOrOptions, options = {}) {
  const {peerId, accountNumber, customDb} = resolvePeerOptions(peerIdOrOptions, null, null, options);
  if(peerId === undefined || peerId === null) {
    return undefined;
  }
  const peerKey = String(peerId);
  for(const queue of findPendingQueuesForRead(accountNumber, customDb)) {
    const pending = queue.fullPeers.get(peerKey);
    if(pending) {
      return pending.payload;
    }
  }
  return runWorkerOrDirectRpc('readFullPeer', accountNumber, {peerId}, customDb, (db) => db.readFullPeer(peerId), undefined);
}

export async function persistForumTopics(peerIdOrOptions, topicsArg, options = {}) {
  const {peerId, value: topics, accountNumber, customDb, immediate} =
    resolvePeerOptions(peerIdOrOptions, 'topics', topicsArg, options);
  if(peerId === undefined || peerId === null || !Array.isArray(topics) || !topics.length) {
    return false;
  }
  const queue = getOrCreateQueue(accountNumber, customDb);
  const peerKey = String(peerId);
  const now = Date.now();
  let enqueuedAny = false;
  for(const topic of topics) {
    if(!topic || topic.id === undefined) continue;
    const numericTopicId = Number(topic.id);
    const key = `${peerKey}:${topic.id}`;
    const signature = computeForumTopicSignature(topic);
    if(queue.lastForumTopicSignatures.get(key) === signature) {
      continue;
    }
    queue.lastForumTopicSignatures.set(key, signature);
    queue.forumTopics.set(key, {
      key,
      peer_id: peerKey,
      topic_id: Number.isNaN(numericTopicId) ? topic.id : numericTopicId,
      updated_at: now,
      payload: topic
    });
    enqueuedAny = true;
  }
  if(!enqueuedAny) {
    return false;
  }
  if(immediate) {
    return !(await flushQueue(queue)).error;
  }
  scheduleQueueFlush(queue);
  return true;
}

export async function readForumTopics(peerIdOrOptions, options = {}) {
  const {peerId, accountNumber, customDb} = resolvePeerOptions(peerIdOrOptions, null, null, options);
  if(peerId === undefined || peerId === null) {
    return [];
  }
  const peerKey = String(peerId);
  const pendingById = new Map();
  for(const queue of findPendingQueuesForRead(accountNumber, customDb)) {
    for(const entry of queue.forumTopics.values()) {
      if(entry && entry.peer_id === peerKey && entry.payload) {
        pendingById.set(String(entry.topic_id), entry.payload);
      }
    }
  }
  const persisted = await runWorkerOrDirectRpc(
    'readForumTopics',
    accountNumber,
    {peerId},
    customDb,
    (db) => db.readForumTopics(peerId),
    []
  );
  if(!pendingById.size) {
    return persisted;
  }
  const merged = new Map();
  for(const topic of persisted) {
    if(topic && topic.id !== undefined) {
      merged.set(String(topic.id), topic);
    }
  }
  for(const [id, topic] of pendingById.entries()) {
    merged.set(id, topic);
  }
  return Array.from(merged.values());
}

function purgePendingPeerMessages(queue, peerKey, mids) {
  if(!queue) return;
  if(mids) {
    for(const mid of mids) {
      const key = `${peerKey}:${mid}`;
      queue.messages.delete(key);
      queue.lastMessageSignatures.delete(key);
    }
    return;
  }
  const prefix = `${peerKey}:`;
  for(const map of [queue.messages, queue.lastMessageSignatures]) {
    for(const key of Array.from(map.keys())) {
      if(key.startsWith(prefix)) map.delete(key);
    }
  }
}

async function waitAndPurgePendingPeer(accountNumber, customDb, peerKey, mids) {
  const queue = pendingQueues.get(customDb ? customDb : `account:${accountNumber}`);
  purgePendingPeerMessages(queue, peerKey, mids);
  if(queue?.flushing) {
    await queue.flushing.catch(() => {});
    purgePendingPeerMessages(queue, peerKey, mids);
  }
}

export async function setProtectedHistoryPeers({accountNumber = 1, peerIds = [], db: customDb} = {}) {
  const nextSet = new Set();
  if(peerIds) {
    for(const peerId of peerIds) {
      if(peerId !== undefined && peerId !== null) nextSet.add(String(peerId));
    }
  }
  const normalized = Array.from(nextSet);
  protectedPeersByAccount.set(accountNumber, nextSet);
  if(customDb) {
    customDb.setProtectedPeers?.(normalized);
    return normalized;
  }
  try {
    getLocalCacheDb(accountNumber).setProtectedPeers?.(normalized);
  } catch(_err) {}
  return runWorkerOrDirectRpc('setProtectedPeers', accountNumber, {peerIds: normalized}, undefined, (db) => db.setProtectedPeers(normalized), normalized);
}

export function isProtectedHistoryPeer(peerId, accountNumber = 1) {
  if(peerId === undefined || peerId === null) return false;
  return Boolean(protectedPeersByAccount.get(accountNumber)?.has(String(peerId)));
}

export async function countCachedPeerMessages({accountNumber = 1, peerId, db: customDb} = {}) {
  if(peerId === undefined || peerId === null) return 0;
  return runWorkerOrDirectRpc('countPeerMessages', accountNumber, {peerId: String(peerId)}, customDb, (db) => db.countPeerMessages(peerId), 0);
}

export async function clearCachedPeerMessages({accountNumber = 1, peerId, db: customDb} = {}) {
  if(peerId === undefined || peerId === null) return 0;
  const peerKey = String(peerId);
  await waitAndPurgePendingPeer(accountNumber, customDb, peerKey);
  return runWorkerOrDirectRpc('clearPeerMessages', accountNumber, {peerId: peerKey}, customDb, (db) => db.clearPeerMessages(peerKey), 0);
}

export async function deleteCachedPeerMessagesByMids({accountNumber = 1, peerId, mids, db: customDb} = {}) {
  if(peerId === undefined || peerId === null || !mids) return 0;
  const list = Array.isArray(mids) ? mids : [mids];
  const normalizedMids = [...new Set(list.filter((mid) => mid !== undefined && mid !== null))];
  if(!normalizedMids.length) return 0;
  const peerKey = String(peerId);
  await waitAndPurgePendingPeer(accountNumber, customDb, peerKey, normalizedMids);
  return runWorkerOrDirectRpc('deletePeerMessagesByMids', accountNumber, {peerId: peerKey, mids: normalizedMids}, customDb, (db) => db.deletePeerMessagesByMids(peerKey, normalizedMids), 0);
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
  protectedPeersByAccount.delete(accountNumber);
  const key = customDb ? customDb : `account:${accountNumber}`;
  const queue = pendingQueues.get(key);
  if(queue) {
    clearQueueTimers(queue);
    queue.dialogs.clear();
    queue.deletedDialogs.clear();
    queue.peers.clear();
    queue.messages.clear();
    queue.fullPeers.clear();
    queue.forumTopics.clear();
    queue.lastDialogSignatures.clear();
    queue.lastPeerSignatures.clear();
    queue.lastMessageSignatures.clear();
    queue.lastFullPeerSignatures.clear();
    queue.lastForumTopicSignatures.clear();
    queue.writesSincePrune = 0;
  }
  try {
    if(!customDb) {
      const workerPromise = postToWorker('clear', accountNumber, {});
      if(workerPromise) {
        try {
          await workerPromise;
          return true;
        } catch(_workerErr) {
          // Graceful fallback to direct LocalCacheDb
        }
      }
    }
    const db = customDb || getLocalCacheDb(accountNumber);
    await db.clear();
    return true;
  } catch(_error) {
    return false;
  }
}
