/**
 * Telegram-specific offline message search & calendar helpers built on top of
 * the generic `localSearch` primitives and `telegramRecordCodec`.
 */

import getPeerId from '@appManagers/utils/peers/getPeerId';
import {GLOBAL_HISTORY_PEER_ID} from '@appManagers/messages/shared';
import {matchesLocalSearch} from '@/ugram/storage/localSearch';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';

export function buildLocalCalendarResult(messages, {offsetDate = 0} = {}) {
  const filtered = (messages || [])
    .filter((msg) => msg && (!offsetDate || (msg.date || 0) <= offsetDate))
    .slice()
    .sort((a, b) => ((b.date || 0) - (a.date || 0)) || (Number(b.mid ?? b.id ?? 0) - Number(a.mid ?? a.id ?? 0)));

  const dayMap = new Map();
  let minDate = 0;
  let minMsgId = 0;

  for(const msg of filtered) {
    const date = msg.date || 0;
    const mid = Number(msg.id ?? msg.mid ?? 0);
    if(!minDate || date < minDate) {
      minDate = date;
      minMsgId = mid;
    }
    const dayStart = Math.floor(date / 86400) * 86400;
    let bucket = dayMap.get(dayStart);
    if(!bucket) {
      bucket = {
        _: 'searchResultsCalendarPeriod',
        date: dayStart,
        min_msg_id: mid,
        max_msg_id: mid,
        count: 0,
        firstMessage: msg
      };
      dayMap.set(dayStart, bucket);
    }
    bucket.count += 1;
    if(mid < bucket.min_msg_id) bucket.min_msg_id = mid;
    if(mid > bucket.max_msg_id) bucket.max_msg_id = mid;
  }

  const periods = [];
  const representativeMessages = [];
  for(const bucket of dayMap.values()) {
    const {firstMessage, ...period} = bucket;
    periods.push(period);
    representativeMessages.push(firstMessage);
  }

  return {
    _: 'messages.searchResultsCalendar',
    pFlags: {},
    count: filtered.length,
    min_date: minDate,
    min_msg_id: minMsgId,
    periods,
    messages: representativeMessages,
    chats: [],
    users: []
  };
}

export async function collectUgramHistoryMessages(appUgramManager, options = {}) {
  if(!appUgramManager) {
    return [];
  }
  try {
    if(typeof appUgramManager.ensureMessageHistoryIndex === 'function') {
      await appUgramManager.ensureMessageHistoryIndex();
    }
  } catch(_err) {
    return [];
  }
  const index = appUgramManager.messageHistoryIndex;
  if(!index || typeof index.entries !== 'function') {
    return [];
  }

  const peerPrefix = options.peerId !== undefined && options.peerId !== null && options.peerId !== 0 ?
    `${options.peerId}:` :
    null;
  const matched = [];
  const seen = new Set();

  for(const [key, records] of index.entries()) {
    if(peerPrefix && !key.startsWith(peerPrefix)) {
      continue;
    }
    if(!Array.isArray(records) || !records.length) {
      continue;
    }
    // Check records newest-first; if an edit snapshot's `before` matches, surface the latest available message (or `before` snapshot)
    let matchedSnapshot = null;
    for(let i = records.length - 1; i >= 0; --i) {
      const record = records[i];
      if(!record?.payload) continue;
      if(record.type === 'messageDeletion' && record.payload.message) {
        const msg = record.payload.message;
        if(!matchedSnapshot && matchesLocalSearch(msg, options, telegramRecordCodec)) {
          matchedSnapshot = msg;
        }
      } else if(record.type === 'messageEdit') {
        if(record.payload.after && !matchedSnapshot && matchesLocalSearch(record.payload.after, options, telegramRecordCodec)) {
          matchedSnapshot = record.payload.after;
        }
        if(record.payload.before && !matchedSnapshot && matchesLocalSearch(record.payload.before, options, telegramRecordCodec)) {
          matchedSnapshot = record.payload.before;
        }
      }
    }
    if(matchedSnapshot) {
      const dedupKey = `${matchedSnapshot.peerId}_${matchedSnapshot.mid ?? matchedSnapshot.id}`;
      if(!seen.has(dedupKey)) {
        seen.add(dedupKey);
        matched.push(matchedSnapshot);
      }
    }
  }

  return matched;
}

export async function runOfflineMessageSearch(manager, options, searchCachedMessagesFn) {
  const {
    peerId,
    threadId,
    monoforumThreadId,
    fromPeerId,
    inputFilter,
    savedReaction,
    query,
    minDate,
    maxDate,
    offsetId = 0,
    offsetPeerId,
    limit = 50
  } = options;
  const effectiveThreadId = threadId || monoforumThreadId;
  const isForum = peerId ? !!manager.appPeersManager?.isForum?.(peerId) : false;
  const isBotforum = peerId ? !!manager.appPeersManager?.isBotforum?.(peerId) : false;
  const matchOptions = {
    peerId,
    threadId: effectiveThreadId,
    fromPeerId,
    inputFilter,
    savedReaction,
    query,
    minDate,
    maxDate,
    isForum,
    isBotforum
  };

  const accountNumber = manager.getAccountNumber?.() || 1;
  const [dbResult, ugramMessages] = await Promise.all([
    searchCachedMessagesFn ?
      searchCachedMessagesFn({
        accountNumber,
        peerId,
        threadId: effectiveThreadId,
        fromPeerId,
        inputFilter,
        savedReaction,
        query,
        minDate,
        maxDate,
        offsetId: 0,
        limit: 1000
      }).catch(() => ({messages: []})) :
      Promise.resolve({messages: []}),
    collectUgramHistoryMessages(manager.appUgramManager, matchOptions)
  ]);

  const byKey = new Map();
  const addMessage = (msg, preferExisting = false) => {
    if(!msg || msg._ === 'messageEmpty') return;
    const mid = msg.mid ?? msg.id;
    const msgPeerId = msg.peerId ?? (msg.peer_id ? getPeerId(msg.peer_id) : peerId);
    if(mid === undefined || msgPeerId === undefined) return;
    const key = `${msgPeerId}_${mid}`;
    if(preferExisting && byKey.has(key)) {
      return;
    }
    byKey.set(key, msg);
  };

  // 1. In-memory messages (freshest)
  if(manager.messagesStorageByPeerId) {
    if(peerId) {
      const storage = manager.getHistoryMessagesStorage?.(peerId);
      if(storage) {
        for(const msg of storage.values()) {
          if(matchesLocalSearch(msg, matchOptions, telegramRecordCodec)) {
            addMessage(msg, false);
          }
        }
      }
    } else {
      for(const key in manager.messagesStorageByPeerId) {
        if(String(key) === String(GLOBAL_HISTORY_PEER_ID)) continue;
        const storage = manager.messagesStorageByPeerId[key];
        if(!storage || typeof storage.values !== 'function') continue;
        for(const msg of storage.values()) {
          if(matchesLocalSearch(msg, matchOptions, telegramRecordCodec)) {
            addMessage(msg, false);
          }
        }
      }
    }
  }

  // 2. LocalCacheDb matches
  const dbMessages = Array.isArray(dbResult) ? dbResult : (dbResult?.messages || []);
  for(const msg of dbMessages) {
    if(matchesLocalSearch(msg, matchOptions, telegramRecordCodec)) {
      addMessage(msg, true);
    }
  }

  // 3. ugramVault deleted & edited history matches
  for(const msg of ugramMessages) {
    addMessage(msg, true);
  }

  // Ensure all returned messages are accessible via getMessageByPeer
  const allMatched = Array.from(byKey.values()).sort((a, b) => {
    return ((b.date || 0) - (a.date || 0)) || (Number(b.mid ?? b.id ?? 0) - Number(a.mid ?? a.id ?? 0));
  });

  for(const msg of allMatched) {
    const msgPeerId = msg.peerId ?? peerId;
    if(msgPeerId !== undefined && manager.getHistoryMessagesStorage) {
      const storage = manager.getHistoryMessagesStorage(msgPeerId);
      if(storage && !manager.getMessageFromStorage?.(storage, msg.mid ?? msg.id)) {
        manager.setMessageToStorage?.(storage, msg);
      }
    }
  }

  let startIdx = 0;
  if(offsetId) {
    if(peerId) {
      startIdx = allMatched.findIndex((msg) => Number(msg.mid ?? msg.id) < Number(offsetId));
      if(startIdx === -1) {
        startIdx = allMatched.length;
      }
    } else {
      const idx = allMatched.findIndex((msg) => {
        const sameMid = Number(msg.mid ?? msg.id) === Number(offsetId);
        return sameMid && (!offsetPeerId || String(msg.peerId) === String(offsetPeerId));
      });
      startIdx = idx !== -1 ? idx + 1 : 0;
    }
  }

  const page = allMatched.slice(startIdx, startIdx + limit);
  const isTopEnd = (startIdx + page.length) >= allMatched.length;
  const isBottomEnd = startIdx === 0;

  return {
    count: allMatched.length,
    history: page.map((msg) => msg.mid ?? msg.id),
    isEnd: {top: isTopEnd, bottom: isBottomEnd},
    offsetIdOffset: startIdx,
    messages: page
  };
}
