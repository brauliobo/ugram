import {
  getLocalCacheDb,
  sanitizeForStructuredClone
} from '@/ugram/storage/localCacheDb';

let workerInstance = null;
let workerFailed = false;
let workerRequestId = 1;
const workerPendingRequests = new Map();
const workerProviderByAccount = new Map();
const workerInitializedAccounts = new Set();
let customWorkerFactory = null;

export function setLocalCacheWorkerProvider(accountNumber, provider) {
  if(!provider || typeof provider !== 'string') {
    throw new Error('[LocalCacheWorkerClient] Explicit provider key is required');
  }
  const key = String(accountNumber ?? 1);
  if(workerProviderByAccount.get(key) !== provider) {
    workerProviderByAccount.set(key, provider);
    workerInitializedAccounts.delete(key);
  }
}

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
  workerInitializedAccounts.clear();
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

export function getLocalCacheWorker() {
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

export function postToWorker(type, accountNumber, payload, timeoutMs = 15000) {
  const worker = getLocalCacheWorker();
  if(!worker) {
    return null;
  }
  const accountKey = String(accountNumber ?? 1);
  const provider = workerProviderByAccount.get(accountKey);
  if(provider && type !== 'init' && !workerInitializedAccounts.has(accountKey)) {
    workerInitializedAccounts.add(accountKey);
    const initId = workerRequestId++;
    try {
      worker.postMessage({id: initId, type: 'init', accountNumber, provider, payload: {provider}});
    } catch(_err) {
      workerInitializedAccounts.delete(accountKey);
    }
  }
  const id = workerRequestId++;
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      if(workerPendingRequests.delete(id)) {
        teardownWorker(new Error(`[LocalCacheWorker] Timeout waiting for ${type}`));
        reject(new Error(`[LocalCacheWorker] Timeout waiting for ${type}`));
      }
    }, timeoutMs);

    workerPendingRequests.set(id, {resolve, reject, timeoutId});

    const message = provider ? {id, type, accountNumber, provider, payload} : {id, type, accountNumber, payload};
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

export async function runWorkerOrDirectRpc(
  type,
  accountNumber,
  payload,
  customDb,
  directFn,
  fallbackValue,
  timeoutMs = 15000
) {
  try {
    if(!customDb) {
      const workerPromise = postToWorker(type, accountNumber, payload, timeoutMs);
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
