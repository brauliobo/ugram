import copy from '@helpers/object/copy';

export function snapshotMessage(message) {
  return message ? copy(message) : undefined;
}

export function mergePreservedHistory(history, preservedMessages, options = {}) {
  const baseHistory = Array.isArray(history) ? history : [];
  if(!preservedMessages?.length) {
    return {
      history: baseHistory,
      restoredMessages: []
    };
  }

  const {
    isTopEnd = false,
    isBottomEnd = false,
    offsetId = 0,
    matchesThread
  } = options;

  const existing = new Set(baseHistory);
  const maxMid = baseHistory.length ? baseHistory[0] : (offsetId || Infinity);
  const minMid = baseHistory.length ? baseHistory[baseHistory.length - 1] : 0;

  const restoredMessages = [];
  for(const message of preservedMessages) {
    const mid = message?.mid;
    if(mid === undefined || existing.has(mid)) {
      continue;
    }
    if(matchesThread && !matchesThread(message)) {
      continue;
    }
    if(!isBottomEnd && mid > maxMid) {
      continue;
    }
    if(!isTopEnd && baseHistory.length && mid < minMid) {
      continue;
    }
    existing.add(mid);
    restoredMessages.push(message);
  }

  if(!restoredMessages.length) {
    return {
      history: baseHistory,
      restoredMessages
    };
  }

  const merged = [
    ...baseHistory,
    ...restoredMessages.map((message) => message.mid)
  ].sort((a, b) => b - a);

  return {
    history: merged,
    restoredMessages
  };
}
