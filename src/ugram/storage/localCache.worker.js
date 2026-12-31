import {getLocalCacheDb} from '@/ugram/storage/localCacheDb';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';

const DEFAULT_WORKER_CODECS = Object.freeze({
  telegram: telegramRecordCodec
});

function resolveWorkerCodec(provider, codecs = DEFAULT_WORKER_CODECS) {
  if(!provider || typeof provider !== 'string') {
    throw new Error('[LocalCacheWorker] Explicit provider key is required in init message');
  }
  const codec = codecs[provider];
  if(!codec) {
    throw new Error(`[LocalCacheWorker] Unknown provider codec: ${String(provider)}`);
  }
  return codec;
}

/**
 * Handles a single request sent to the dedicated local-cache worker.
 * Exported so unit tests can exercise the exact worker protocol directly.
 */
export async function handleLocalCacheWorkerMessage(message, {codecs = DEFAULT_WORKER_CODECS} = {}) {
  const {id, type, accountNumber = 1, provider, payload = {}} = message || {};
  try {
    const providerKey = provider || payload?.provider;
    if(type === 'init') {
      const codec = resolveWorkerCodec(providerKey, codecs);
      const db = getLocalCacheDb(accountNumber, {codec});
      await db.ensureSchemaVersion();
      return {id, ok: true, result: {initialized: true, provider: providerKey}};
    }

    const db = providerKey ?
      getLocalCacheDb(accountNumber, {codec: resolveWorkerCodec(providerKey, codecs)}) :
      getLocalCacheDb(accountNumber);

    if(type === 'flush') {
      await db.ensureSchemaVersion();
      const {
        peers = [],
        dialogs = [],
        messages = [],
        fullPeers = [],
        forumTopics = [],
        deletedDialogs = [],
        protectedPeerIds,
        shouldPrune = false
      } = payload;

      if(Array.isArray(protectedPeerIds)) {
        db.setProtectedPeers(protectedPeerIds);
      }

      const flushed = await db.writeBatch({
        peers,
        dialogs,
        messages,
        fullPeers,
        forumTopics,
        deletedDialogs
      });

      let pruned;
      if(shouldPrune) {
        pruned = await db.prune();
      }

      return {
        id,
        ok: true,
        result: {
          flushed,
          dialogs: dialogs.length,
          peers: peers.length,
          messages: messages.length,
          fullPeers: fullPeers.length,
          forumTopics: forumTopics.length,
          deletedDialogs: deletedDialogs.length,
          pruned
        }
      };
    }

    if(type === 'readCachedMessagesPage') {
      const result = await db.readCachedMessagesPage(payload);
      return {id, ok: true, result};
    }

    if(type === 'searchCachedMessages') {
      const result = await db.searchCachedMessages(payload);
      return {id, ok: true, result};
    }

    if(type === 'getCachedSearchCounters') {
      const result = await db.getCachedSearchCounters(payload);
      return {id, ok: true, result};
    }

    if(type === 'persistFullPeer') {
      await db.persistFullPeer(payload.peerId, payload.fullPeer);
      return {id, ok: true, result: true};
    }

    if(type === 'readFullPeer') {
      const result = await db.readFullPeer(payload.peerId);
      return {id, ok: true, result};
    }

    if(type === 'persistForumTopics') {
      await db.persistForumTopics(payload.peerId, payload.topics);
      return {id, ok: true, result: true};
    }

    if(type === 'readForumTopics') {
      const result = await db.readForumTopics(payload.peerId);
      return {id, ok: true, result};
    }

    if(type === 'setProtectedPeers') {
      const result = db.setProtectedPeers(payload.peerIds);
      return {id, ok: true, result};
    }

    if(type === 'countPeerMessages') {
      const result = await db.countPeerMessages(payload.peerId);
      return {id, ok: true, result};
    }

    if(type === 'clearPeerMessages') {
      const result = await db.clearPeerMessages(payload.peerId);
      return {id, ok: true, result};
    }

    if(type === 'deletePeerMessagesByMids') {
      const result = await db.deletePeerMessagesByMids(payload.peerId, payload.mids);
      return {id, ok: true, result};
    }

    if(type === 'prune') {
      await db.ensureSchemaVersion();
      const pruned = await db.prune(payload.limits);
      return {id, ok: true, result: pruned};
    }

    if(type === 'clear') {
      await db.clear();
      return {id, ok: true, result: true};
    }

    return {
      id,
      ok: false,
      error: `[LocalCacheWorker] Unknown message type: ${String(type)}`
    };
  } catch(err) {
    return {
      id,
      ok: false,
      error: err?.message || String(err)
    };
  }
}

if(
  typeof self !== 'undefined' &&
  typeof self.addEventListener === 'function' &&
  typeof window === 'undefined'
) {
  self.addEventListener('message', async(event) => {
    const response = await handleLocalCacheWorkerMessage(event.data);
    self.postMessage(response);
  });
}
