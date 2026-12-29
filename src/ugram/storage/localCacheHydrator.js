import {
  DEFAULT_LOCAL_CACHE_LIMITS,
  getLocalCacheDb,
  sanitizeForStructuredClone
} from '@/ugram/storage/localCacheDb';

export const LOCAL_CACHE_HYDRATOR_DEFAULTS = {
  coalesceDebounceMs: 1500,
  maxCoalesceWaitMs: 5000,
  idleTimeoutMs: 1500,
  pruneMinIntervalMs: 30000,
  pruneWriteThreshold: 100,
  workerRpcTimeoutMs: 15000
};

const pendingQueues = new Map();
const protectedPeersByAccount = new Map();

let workerInstance = null;
let workerFailed = false;
let workerRequestId = 1;
const workerPendingRequests = new Map();
let customWorkerFactory = null;

function rejectAllPendingWorkerRequests(reason) {
  for(const [id, entry] of workerPendingRequests.entries()) {
    clearTimeout(entry.timeoutId);
    entry.reject(reason);
    workerPendingRequests.delete(id);
  }
}

function teardownWorker(reason) {
  if(workerInstance) {
    try {
      workerInstance.terminate?.();
    } catch(_error) {
      // Ignore termination errors
    }
    workerInstance = null;
  }
  workerFailed = true;
  if(reason) {
    rejectAllPendingWorkerRequests(reason);
  }
}

export function setLocalCacheWorkerFactory(factory) {
  resetLocalCacheWorker();
  customWorkerFactory = typeof factory === 'function' ? factory : null;
}

export function resetLocalCacheWorker() {
  teardownWorker(new Error('[LocalCacheHydrator] Worker reset'));
  workerFailed = false;
}

function getLocalCacheWorker() {
  if(workerFailed) {
    return null;
  }
  if(workerInstance) {
    return workerInstance;
  }
  if(!customWorkerFactory && typeof Worker === 'undefined') {
    workerFailed = true;
    return null;
  }
  try {
    const worker = customWorkerFactory ?
      customWorkerFactory() :
      new Worker(new URL('./localCache.worker.js', import.meta.url), {type: 'module'});
    if(!worker || typeof worker.postMessage !== 'function') {
      workerFailed = true;
      return null;
    }
    const onMessage = (event) => {
      const data = event?.data;
      if(!data || data.id === undefined) {
        return;
      }
      const entry = workerPendingRequests.get(data.id);
      if(!entry) {
        return;
      }
      clearTimeout(entry.timeoutId);
      workerPendingRequests.delete(data.id);
      if(data.ok) {
        entry.resolve(data.result);
      } else {
        entry.reject(new Error(data.error || '[LocalCacheWorker] Operation failed'));
      }
    };
    const onError = (err) => {
      teardownWorker(err instanceof Error ? err : new Error('[LocalCacheWorker] Worker error'));
    };
    if(typeof worker.addEventListener === 'function') {
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
    } else {
      worker.onmessage = onMessage;
      worker.onerror = onError;
    }
    workerInstance = worker;
    return workerInstance;
  } catch(_error) {
    workerFailed = true;
    return null;
  }
}

function postToWorker(type, accountNumber, payload) {
  const worker = getLocalCacheWorker();
  if(!worker) {
    return null;
  }
  const id = workerRequestId++;
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      if(workerPendingRequests.delete(id)) {
        teardownWorker(new Error(`[LocalCacheWorker] Timeout waiting for ${type}`));
        reject(new Error(`[LocalCacheWorker] Timeout waiting for ${type}`));
      }
    }, LOCAL_CACHE_HYDRATOR_DEFAULTS.workerRpcTimeoutMs);

    workerPendingRequests.set(id, {resolve, reject, timeoutId});

    const message = {id, type, accountNumber, payload};
    try {
      worker.postMessage(message);
    } catch(err) {
      if(err && err.name === 'DataCloneError') {
        try {
          worker.postMessage({
            id,
            type,
            accountNumber,
            payload: sanitizeForStructuredClone(payload)
          });
          return;
        } catch(retryErr) {
          clearTimeout(timeoutId);
          workerPendingRequests.delete(id);
          reject(retryErr);
          return;
        }
      }
      clearTimeout(timeoutId);
      workerPendingRequests.delete(id);
      teardownWorker(err);
      reject(err);
    }
  });
}

function scheduleAfterIdle(callback) {
  if(typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(() => callback(), {timeout: LOCAL_CACHE_HYDRATOR_DEFAULTS.idleTimeoutMs});
    return () => {
      if(typeof cancelIdleCallback === 'function') {
        cancelIdleCallback(id);
      }
    };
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
  return `${msg.date ?? 0}|${msg.edit_date ?? 0}|${msg.views ?? 0}|${msg.forwards ?? 0}|${msg.message?.length ?? 0}|${msg.reactions?.results?.length ?? 0}|${msg.media?._ ?? ''}`;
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
      lastDialogSignatures: new Map(),
      lastPeerSignatures: new Map(),
      lastMessageSignatures: new Map(),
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

async function flushQueueDirect(queue, {dialogs, deletedDialogs, peers, messages, shouldPrune}) {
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
    ops.push(db.deleteMany('dialogs', deletedDialogs));
  }
  await Promise.all(ops);

  if(shouldPrune) {
    await db.prune();
  }

  return {
    flushed: true,
    dialogs: dialogs.length,
    peers: peers.length,
    messages: messages.length,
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

  queue.dialogs.clear();
  queue.deletedDialogs.clear();
  queue.peers.clear();
  queue.messages.clear();

  if(!dialogs.length && !deletedDialogs.length && !peers.length && !messages.length) {
    return {flushed: false, dialogs: 0, peers: 0, messages: 0, deletedDialogs: 0};
  }

  const writeCount = dialogs.length + peers.length + messages.length;
  const shouldPrune = shouldRunPrune(queue, writeCount);
  const protectedSet = protectedPeersByAccount.get(queue.accountNumber);
  const batch = {
    dialogs,
    deletedDialogs,
    peers,
    messages,
    shouldPrune,
    protectedPeerIds: protectedSet ? Array.from(protectedSet) : undefined
  };

  try {
    // Offload to dedicated background Worker whenever no customDb is injected
    if(!queue.db) {
      const workerPromise = postToWorker('flush', queue.accountNumber, batch);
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
    return {flushed: false, dialogs: 0, peers: 0, messages: 0, deletedDialogs: 0, error};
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
      if(queue.dialogs.size || queue.peers.size || queue.messages.size || queue.deletedDialogs.size) {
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

async function runWorkerOrDirectRpc(type, accountNumber, payload, customDb, directFn, fallbackValue) {
  try {
    if(!customDb) {
      const workerPromise = postToWorker(type, accountNumber, payload);
      if(workerPromise) {
        try {
          return await workerPromise;
        } catch(_workerErr) {
          // Graceful fallback to direct LocalCacheDb
        }
      }
    }
    const db = customDb || getLocalCacheDb(accountNumber);
    return await directFn(db);
  } catch(_error) {
    return fallbackValue;
  }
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

export async function persistFullPeer(peerIdOrOptions, fullPeerArg, options = {}) {
  const isObj = peerIdOrOptions && typeof peerIdOrOptions === 'object';
  const peerId = isObj ? peerIdOrOptions.peerId : peerIdOrOptions;
  const fullPeer = isObj ? peerIdOrOptions.fullPeer : fullPeerArg;
  const accountNumber = (isObj ? peerIdOrOptions.accountNumber : options.accountNumber) ?? 1;
  const customDb = isObj ? peerIdOrOptions.db : options.db;
  if(peerId === undefined || peerId === null || !fullPeer) {
    return false;
  }
  return runWorkerOrDirectRpc(
    'persistFullPeer',
    accountNumber,
    {peerId, fullPeer},
    customDb,
    async(db) => {
      await db.persistFullPeer(peerId, fullPeer);
      return true;
    },
    false
  );
}

export async function readFullPeer(peerIdOrOptions, options = {}) {
  const isObj = peerIdOrOptions && typeof peerIdOrOptions === 'object';
  const peerId = isObj ? peerIdOrOptions.peerId : peerIdOrOptions;
  const accountNumber = (isObj ? peerIdOrOptions.accountNumber : options.accountNumber) ?? 1;
  const customDb = isObj ? peerIdOrOptions.db : options.db;
  if(peerId === undefined || peerId === null) {
    return undefined;
  }
  return runWorkerOrDirectRpc(
    'readFullPeer',
    accountNumber,
    {peerId},
    customDb,
    (db) => db.readFullPeer(peerId),
    undefined
  );
}

export async function persistForumTopics(peerIdOrOptions, topicsArg, options = {}) {
  const isObj = peerIdOrOptions && typeof peerIdOrOptions === 'object';
  const peerId = isObj ? peerIdOrOptions.peerId : peerIdOrOptions;
  const topics = isObj ? peerIdOrOptions.topics : topicsArg;
  const accountNumber = (isObj ? peerIdOrOptions.accountNumber : options.accountNumber) ?? 1;
  const customDb = isObj ? peerIdOrOptions.db : options.db;
  if(peerId === undefined || peerId === null || !Array.isArray(topics) || !topics.length) {
    return false;
  }
  return runWorkerOrDirectRpc(
    'persistForumTopics',
    accountNumber,
    {peerId, topics},
    customDb,
    async(db) => {
      await db.persistForumTopics(peerId, topics);
      return true;
    },
    false
  );
}

export async function readForumTopics(peerIdOrOptions, options = {}) {
  const isObj = peerIdOrOptions && typeof peerIdOrOptions === 'object';
  const peerId = isObj ? peerIdOrOptions.peerId : peerIdOrOptions;
  const accountNumber = (isObj ? peerIdOrOptions.accountNumber : options.accountNumber) ?? 1;
  const customDb = isObj ? peerIdOrOptions.db : options.db;
  if(peerId === undefined || peerId === null) {
    return [];
  }
  return runWorkerOrDirectRpc(
    'readForumTopics',
    accountNumber,
    {peerId},
    customDb,
    (db) => db.readForumTopics(peerId),
    []
  );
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
    queue.lastDialogSignatures.clear();
    queue.lastPeerSignatures.clear();
    queue.lastMessageSignatures.clear();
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
