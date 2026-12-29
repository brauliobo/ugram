const SLOWMODE_WAIT_RE = /SLOWMODE_WAIT_(\d+)/;

export function parseSlowModeWaitSeconds(error) {
  if(!error) {
    return 0;
  }

  const candidates = typeof error === 'string' ?
    [error] :
    [error.type, error.error_message, error.message];

  for(const candidate of candidates) {
    if(typeof candidate !== 'string') {
      continue;
    }
    const match = SLOWMODE_WAIT_RE.exec(candidate);
    if(match) {
      const seconds = parseInt(match[1], 10);
      return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
    }
  }

  return 0;
}

export function createSlowModeQueue({
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  safetyMarginMs = 300,
  onQueueUpdate
} = {}) {
  const queues = new Map();

  function getOrCreateState(peerId) {
    let state = queues.get(peerId);
    if(!state) {
      state = {
        nextAllowedAtMs: 0,
        timer: null,
        running: false,
        currentEntry: null,
        entries: []
      };
      queues.set(peerId, state);
    }
    return state;
  }

  function clearStateTimer(state) {
    if(state.timer !== null) {
      clearTimer(state.timer);
      state.timer = null;
    }
  }

  function cleanupIfIdle(peerId, state) {
    if(!state.running && state.entries.length === 0 && state.timer === null && state.nextAllowedAtMs <= now()) {
      queues.delete(peerId);
    }
  }

  function notifyEntry(peerId, key, sendAtMs, position) {
    if(typeof onQueueUpdate === 'function' && key !== undefined && key !== null) {
      onQueueUpdate({peerId, key, sendAtMs, position});
    }
  }

  function notifyQueuedEntries(peerId, state) {
    if(typeof onQueueUpdate !== 'function' || !state.entries.length) {
      return;
    }

    const currentNow = now();
    let cursorMs = state.nextAllowedAtMs;
    if(state.running && state.currentEntry) {
      const runningCooldownMs = Math.max(0, Number(state.currentEntry.getCooldownMs?.()) || 0);
      if(runningCooldownMs > 0) {
        cursorMs = Math.max(cursorMs, currentNow + runningCooldownMs + safetyMarginMs);
      }
    }

    for(let i = 0; i < state.entries.length; ++i) {
      const entry = state.entries[i];
      const entryWaitAtMs = entry.waitUntilMs > currentNow ? entry.waitUntilMs + safetyMarginMs : 0;
      const sendAtMs = Math.max(cursorMs, entryWaitAtMs);
      if(sendAtMs > currentNow) {
        notifyEntry(peerId, entry.key, sendAtMs, i + 1);
      }
      const cooldownMs = Math.max(0, Number(entry.getCooldownMs?.()) || 0);
      if(cooldownMs > 0) {
        cursorMs = Math.max(sendAtMs, currentNow) + cooldownMs + safetyMarginMs;
      }
    }
  }

  function runEntry(peerId, state, entry) {
    state.running = true;
    state.currentEntry = entry;
    entry.waitUntilMs = 0;
    if(state.entries.length) {
      notifyQueuedEntries(peerId, state);
    }

    let resultPromise;
    try {
      resultPromise = Promise.resolve(entry.execute());
    } catch(err) {
      resultPromise = Promise.reject(err);
    }

    resultPromise.then((result) => {
      state.running = false;
      state.currentEntry = null;
      const cooldownMs = Math.max(0, Number(entry.getCooldownMs?.()) || 0);
      if(cooldownMs > 0) {
        state.nextAllowedAtMs = now() + cooldownMs + safetyMarginMs;
      }
      if(!entry.cancelled) {
        notifyEntry(peerId, entry.key, 0, 0);
        entry.resolve(result);
      }
      pump(peerId);
    }, (error) => {
      state.running = false;
      state.currentEntry = null;
      const waitSeconds = parseSlowModeWaitSeconds(error);
      if(waitSeconds > 0) {
        state.nextAllowedAtMs = now() + waitSeconds * 1000 + safetyMarginMs;
        if(!entry.cancelled) {
          state.entries.unshift(entry);
        }
        pump(peerId);
        return;
      }
      if(!entry.cancelled) {
        notifyEntry(peerId, entry.key, 0, 0);
        entry.reject(error);
      }
      pump(peerId);
    });
  }

  function pump(peerId) {
    const state = queues.get(peerId);
    if(!state || state.running) {
      return;
    }

    while(state.entries.length && state.entries[0].cancelled) {
      state.entries.shift();
    }

    if(!state.entries.length) {
      clearStateTimer(state);
      cleanupIfIdle(peerId, state);
      return;
    }

    const nextEntry = state.entries[0];
    const currentNow = now();
    const entryWaitAtMs = nextEntry.waitUntilMs > currentNow ? nextEntry.waitUntilMs + safetyMarginMs : 0;
    const targetAtMs = Math.max(state.nextAllowedAtMs, entryWaitAtMs);
    if(targetAtMs > state.nextAllowedAtMs) {
      state.nextAllowedAtMs = targetAtMs;
    }

    const delayMs = targetAtMs - currentNow;
    if(delayMs > 0) {
      clearStateTimer(state);
      notifyQueuedEntries(peerId, state);
      state.timer = setTimer(() => {
        state.timer = null;
        pump(peerId);
      }, delayMs);
      return;
    }

    clearStateTimer(state);
    state.entries.shift();
    runEntry(peerId, state, nextEntry);
  }

  function enqueue({peerId, key, waitUntilMs = 0, getCooldownMs, execute}) {
    const state = getOrCreateState(peerId);
    const currentNow = now();
    const normalizedWaitUntilMs = Number(waitUntilMs) > 0 ? Number(waitUntilMs) : 0;

    return new Promise((resolve, reject) => {
      const entry = {
        key,
        waitUntilMs: normalizedWaitUntilMs,
        getCooldownMs,
        execute,
        resolve,
        reject,
        cancelled: false
      };

      if(!state.running && state.entries.length === 0) {
        const entryWaitAtMs = normalizedWaitUntilMs > currentNow ? normalizedWaitUntilMs + safetyMarginMs : 0;
        const targetAtMs = Math.max(state.nextAllowedAtMs, entryWaitAtMs);
        if(targetAtMs <= currentNow) {
          clearStateTimer(state);
          runEntry(peerId, state, entry);
          return;
        }
        state.nextAllowedAtMs = targetAtMs;
      }

      state.entries.push(entry);
      if(state.running) {
        notifyQueuedEntries(peerId, state);
      } else {
        pump(peerId);
      }
    });
  }

  function cancel(peerId, key) {
    const state = queues.get(peerId);
    if(!state) {
      return false;
    }

    if(state.currentEntry && state.currentEntry.key === key && !state.currentEntry.cancelled) {
      state.currentEntry.cancelled = true;
      notifyEntry(peerId, key, 0, 0);
      state.currentEntry.resolve(undefined);
      return true;
    }

    const idx = state.entries.findIndex((entry) => entry.key === key && !entry.cancelled);
    if(idx === -1) {
      return false;
    }

    const [removed] = state.entries.splice(idx, 1);
    removed.cancelled = true;
    notifyEntry(peerId, key, 0, 0);
    removed.resolve(undefined);

    if(!state.running) {
      if(state.entries.length === 0) {
        clearStateTimer(state);
        cleanupIfIdle(peerId, state);
      } else {
        pump(peerId);
      }
    } else if(state.entries.length) {
      notifyQueuedEntries(peerId, state);
    }

    return true;
  }

  function clear() {
    for(const [peerId, state] of queues) {
      clearStateTimer(state);
      if(state.currentEntry && !state.currentEntry.cancelled) {
        state.currentEntry.cancelled = true;
        notifyEntry(peerId, state.currentEntry.key, 0, 0);
        state.currentEntry.resolve(undefined);
      }
      for(const entry of state.entries) {
        if(!entry.cancelled) {
          entry.cancelled = true;
          notifyEntry(peerId, entry.key, 0, 0);
          entry.resolve(undefined);
        }
      }
      state.entries.length = 0;
    }
    queues.clear();
  }

  function getPendingCount(peerId) {
    const state = queues.get(peerId);
    if(!state) {
      return 0;
    }
    return state.entries.filter((entry) => !entry.cancelled).length;
  }

  function getNextAllowedAt(peerId) {
    const state = queues.get(peerId);
    return state ? state.nextAllowedAtMs : 0;
  }

  return {
    enqueue,
    cancel,
    clear,
    getPendingCount,
    getNextAllowedAt
  };
}
