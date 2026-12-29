import rootScope from '@lib/rootScope';
import {persistMessagesSnapshot} from '@/ugram/storage/localCacheHydrator';
import {parseFloodWaitMs} from '@/ugram/storage/localHistorySyncer';

export const DEFAULT_HISTORY_DOWNLOAD_PAGE_SIZE = 100;
export const DEFAULT_HISTORY_DOWNLOAD_PAGE_SPACING_MS = 350;
export const DEFAULT_HISTORY_DOWNLOAD_MAX_FLOOD_RETRIES = 3;

function createIdleStatus(peerId) {
  return {
    peerId,
    running: false,
    completed: false,
    cancelled: false,
    savedCount: 0,
    totalCount: 0,
    pagesFetched: 0,
    floodWaitUntil: 0,
    error: null,
    startedAt: 0,
    finishedAt: 0
  };
}

function isReachedTopEnd(isEnd) {
  if(typeof isEnd === 'boolean') {
    return isEnd;
  }
  return Boolean(isEnd && isEnd.top);
}

function extractNumericMid(msgOrMid) {
  const raw = typeof msgOrMid === 'object' && msgOrMid !== null ?
    (msgOrMid.mid ?? msgOrMid.id) :
    msgOrMid;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function createChatHistoryDownloader(options = {}) {
  const defaultPageSize = options.pageSize ?? DEFAULT_HISTORY_DOWNLOAD_PAGE_SIZE;
  const defaultPageSpacingMs = options.pageSpacingMs ?? DEFAULT_HISTORY_DOWNLOAD_PAGE_SPACING_MS;
  const maxFloodRetries = options.maxFloodRetries ?? DEFAULT_HISTORY_DOWNLOAD_MAX_FLOOD_RETRIES;
  const now = options.now || (() => Date.now());
  const defaultManagers = options.managers || null;

  const jobs = new Map();
  const peerListeners = new Map();
  const allListeners = new Set();

  function getStatus(peerId) {
    if(peerId === undefined || peerId === null) {
      return createIdleStatus(peerId);
    }
    const job = jobs.get(String(peerId));
    return job ? Object.assign({}, job.status) : createIdleStatus(peerId);
  }

  function isRunning(peerId) {
    if(peerId === undefined || peerId === null) {
      return false;
    }
    return Boolean(jobs.get(String(peerId))?.status?.running);
  }

  function emitStatus(peerKey) {
    const job = jobs.get(peerKey);
    if(!job) {
      return;
    }
    const snapshot = Object.assign({}, job.status);
    const listeners = peerListeners.get(peerKey);
    if(listeners) {
      for(const listener of listeners) {
        try {
          listener(snapshot);
        } catch(_err) {}
      }
    }
    for(const listener of allListeners) {
      try {
        listener(snapshot);
      } catch(_err) {}
    }
  }

  function clearJobSleep(job) {
    if(job.sleepTimer !== null) {
      clearTimeout(job.sleepTimer);
      job.sleepTimer = null;
    }
    if(job.wakeSleep) {
      const resolve = job.wakeSleep;
      job.wakeSleep = null;
      resolve();
    }
  }

  function sleepForJob(job, ms) {
    if(ms <= 0 || job.cancelled) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if(settled) {
          return;
        }
        settled = true;
        if(job.sleepTimer !== null) {
          clearTimeout(job.sleepTimer);
          job.sleepTimer = null;
        }
        if(job.wakeSleep === done) {
          job.wakeSleep = null;
        }
        resolve();
      };
      job.wakeSleep = done;
      job.sleepTimer = setTimeout(done, ms);
    });
  }

  async function collectPageMessages(managers, peerId, result) {
    if(!result) {
      return {messages: [], lowestMid: Infinity};
    }

    let messages = [];
    let lowestMid = Infinity;

    const considerMid = (val) => {
      const num = extractNumericMid(val);
      if(num !== null && num < lowestMid) {
        lowestMid = num;
      }
    };

    if(Array.isArray(result.messages) && result.messages.length) {
      for(const msg of result.messages) {
        if(!msg || msg._ === 'messageEmpty') {
          continue;
        }
        const mid = msg.mid ?? msg.id;
        if(mid === undefined || mid === null) {
          continue;
        }
        messages.push(msg);
        considerMid(mid);
      }
    } else if(Array.isArray(result.history) && result.history.length) {
      const getMessageByPeer = managers.appMessagesManager?.getMessageByPeer?.bind(managers.appMessagesManager);
      if(getMessageByPeer) {
        const resolved = await Promise.all(result.history.map(async(mid) => {
          considerMid(mid);
          try {
            return await getMessageByPeer(peerId, mid);
          } catch(_err) {
            return undefined;
          }
        }));
        messages = resolved.filter((msg) => msg && msg._ !== 'messageEmpty' && (msg.mid !== undefined || msg.id !== undefined));
        for(const msg of messages) {
          considerMid(msg);
        }
      } else {
        for(const mid of result.history) {
          considerMid(mid);
        }
      }
    }

    if(Array.isArray(result.history)) {
      for(const mid of result.history) {
        considerMid(mid);
      }
    }

    return {messages, lowestMid};
  }

  async function runDownload(job, startOptions) {
    const {peerId, peerKey, status} = job;
    const managers = startOptions.managers || defaultManagers || rootScope.managers;
    const accountNumber = startOptions.accountNumber ?? 1;
    const pageSize = startOptions.pageSize ?? defaultPageSize;
    const pageSpacingMs = startOptions.pageSpacingMs ?? defaultPageSpacingMs;
    const db = startOptions.db;

    if(!managers?.appMessagesManager?.getHistory) {
      status.running = false;
      status.error = 'appMessagesManager.getHistory is unavailable';
      status.finishedAt = now();
      emitStatus(peerKey);
      return Object.assign({}, status);
    }

    try {
      await managers.appUgramManager?.setKeepFullChatHistory?.(peerId, true);
    } catch(_err) {
      // Non-fatal if appUgramManager is unavailable
    }

    if(job.cancelled) {
      return Object.assign({}, status);
    }

    const seenMids = new Set();
    let offsetId = 0;

    while(!job.cancelled) {
      let pageResult;
      let floodRetries = 0;

      while(!job.cancelled) {
        try {
          pageResult = await managers.appMessagesManager.getHistory({
            peerId,
            offsetId,
            limit: pageSize
          });
          status.floodWaitUntil = 0;
          break;
        } catch(error) {
          if(job.cancelled) {
            return Object.assign({}, status);
          }
          const floodMs = parseFloodWaitMs(error);
          if(floodMs > 0 && floodRetries < maxFloodRetries) {
            floodRetries += 1;
            status.floodWaitUntil = now() + floodMs;
            emitStatus(peerKey);
            await sleepForJob(job, floodMs);
            if(job.cancelled) {
              return Object.assign({}, status);
            }
            status.floodWaitUntil = 0;
            emitStatus(peerKey);
            continue;
          }
          status.floodWaitUntil = 0;
          status.running = false;
          status.error = error?.type || error?.message || String(error);
          status.finishedAt = now();
          emitStatus(peerKey);
          return Object.assign({}, status);
        }
      }

      if(job.cancelled) {
        return Object.assign({}, status);
      }

      if(typeof pageResult?.count === 'number' && pageResult.count > 0) {
        status.totalCount = Math.max(status.totalCount, pageResult.count);
      }

      const {messages, lowestMid} = await collectPageMessages(managers, peerId, pageResult);
      if(job.cancelled) {
        return Object.assign({}, status);
      }

      if(messages.length) {
        await persistMessagesSnapshot({
          accountNumber,
          peerId,
          messages,
          maxMessagesPerChat: Infinity,
          immediate: true,
          db
        });
        for(const msg of messages) {
          const mid = msg.mid ?? msg.id;
          if(mid !== undefined && mid !== null) {
            seenMids.add(String(mid));
          }
        }
      }

      status.pagesFetched += 1;
      status.savedCount = seenMids.size;
      if(status.totalCount < status.savedCount) {
        status.totalCount = status.savedCount;
      }
      emitStatus(peerKey);

      if(job.cancelled) {
        return Object.assign({}, status);
      }

      const reachedEnd = isReachedTopEnd(pageResult?.isEnd);
      const noOlderMid = lowestMid === Infinity || (offsetId > 0 && lowestMid >= offsetId);
      if(reachedEnd || noOlderMid) {
        status.running = false;
        status.completed = true;
        status.floodWaitUntil = 0;
        status.finishedAt = now();
        emitStatus(peerKey);
        return Object.assign({}, status);
      }

      offsetId = lowestMid;
      if(pageSpacingMs > 0) {
        await sleepForJob(job, pageSpacingMs);
      }
    }

    return Object.assign({}, status);
  }

  function start(peerId, startOptions = {}) {
    if(peerId === undefined || peerId === null) {
      return Promise.resolve(createIdleStatus(peerId));
    }
    const peerKey = String(peerId);
    const existing = jobs.get(peerKey);
    if(existing && existing.status.running) {
      return existing.promise;
    }

    const status = {
      peerId,
      running: true,
      completed: false,
      cancelled: false,
      savedCount: 0,
      totalCount: 0,
      pagesFetched: 0,
      floodWaitUntil: 0,
      error: null,
      startedAt: now(),
      finishedAt: 0
    };
    const job = {
      peerId,
      peerKey,
      status,
      cancelled: false,
      sleepTimer: null,
      wakeSleep: null,
      promise: null
    };
    jobs.set(peerKey, job);
    emitStatus(peerKey);

    job.promise = runDownload(job, startOptions);
    return job.promise;
  }

  function stop(peerId) {
    if(peerId === undefined || peerId === null) {
      return false;
    }
    const peerKey = String(peerId);
    const job = jobs.get(peerKey);
    if(!job || !job.status.running) {
      return false;
    }
    job.cancelled = true;
    job.status.running = false;
    job.status.cancelled = true;
    job.status.floodWaitUntil = 0;
    job.status.finishedAt = now();
    clearJobSleep(job);
    emitStatus(peerKey);
    return true;
  }

  function cancel(peerId) {
    return stop(peerId);
  }

  function subscribe(peerId, listener) {
    if(peerId === undefined || peerId === null || typeof listener !== 'function') {
      return () => {};
    }
    const peerKey = String(peerId);
    let set = peerListeners.get(peerKey);
    if(!set) {
      set = new Set();
      peerListeners.set(peerKey, set);
    }
    set.add(listener);
    try {
      listener(getStatus(peerId));
    } catch(_err) {}
    return () => {
      const current = peerListeners.get(peerKey);
      if(current) {
        current.delete(listener);
        if(!current.size) {
          peerListeners.delete(peerKey);
        }
      }
    };
  }

  function subscribeAll(listener) {
    if(typeof listener !== 'function') {
      return () => {};
    }
    allListeners.add(listener);
    return () => {
      allListeners.delete(listener);
    };
  }

  return {
    start,
    stop,
    cancel,
    getStatus,
    isRunning,
    subscribe,
    subscribeAll
  };
}

export const chatHistoryDownloader = createChatHistoryDownloader();
export default chatHistoryDownloader;
