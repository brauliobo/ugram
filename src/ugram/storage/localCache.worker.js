import {getLocalCacheDb} from '@/ugram/storage/localCacheDb';

/**
 * Handles a single request sent to the dedicated local-cache worker.
 * Exported so unit tests can exercise the exact worker protocol directly.
 */
export async function handleLocalCacheWorkerMessage(message) {
  const {id, type, accountNumber = 1, payload = {}} = message || {};
  try {
    const db = getLocalCacheDb(accountNumber);

    if(type === 'flush') {
      await db.ensureSchemaVersion();
      const {
        peers = [],
        dialogs = [],
        messages = [],
        deletedDialogs = [],
        shouldPrune = false
      } = payload;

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
      if(ops.length) {
        await Promise.all(ops);
      }

      let pruned;
      if(shouldPrune) {
        pruned = await db.prune();
      }

      return {
        id,
        ok: true,
        result: {
          flushed: ops.length > 0,
          dialogs: dialogs.length,
          peers: peers.length,
          messages: messages.length,
          deletedDialogs: deletedDialogs.length,
          pruned
        }
      };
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
