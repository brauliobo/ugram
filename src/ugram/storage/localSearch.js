/**
 * Provider-neutral local cache search, tokenization, query execution, and
 * message pruning. Record-format reads are delegated to an injected
 * `recordCodec` (see `./recordCodec.js`).
 */

import {validateRecordCodec} from '@/ugram/storage/recordCodec';

const DEFAULT_MAX_TOKENS = 24;
const DEFAULT_MIN_TOKEN_LEN = 3;
const DEFAULT_MAX_TOKEN_LEN = 16;

export function normalizeSearchText(text) {
  if(typeof text !== 'string' || !text) {
    return '';
  }
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ё/g, 'е');
}

export function splitNormalizedWords(normalized) {
  if(!normalized) {
    return [];
  }
  const matches = normalized.match(/[\p{L}\p{N}]+/gu);
  return matches || [];
}

export function extractSearchTokensFromText(rawText, options = {}) {
  if(!rawText) {
    return [];
  }
  const maxTokens = options.maxTokens ?? DEFAULT_MAX_TOKENS;
  const minLen = options.minLen ?? DEFAULT_MIN_TOKEN_LEN;
  const maxLen = options.maxLen ?? DEFAULT_MAX_TOKEN_LEN;
  // Split camelCase and letter/digit transitions (e.g. Report2026Final.pdf -> Report 2026 Final pdf)
  const expanded = rawText
    .replace(/([\p{Ll}])([\p{Lu}])/gu, '$1 $2')
    .replace(/([\p{L}])([\p{N}])/gu, '$1 $2')
    .replace(/([\p{N}])([\p{L}])/gu, '$1 $2');
  const normalized = normalizeSearchText(expanded);
  if(!normalized) {
    return [];
  }
  const words = splitNormalizedWords(normalized);
  const tokens = [];
  const seen = new Set();

  // First pass: add full normalized words (up to maxLen) so long messages still index every distinct word
  for(const word of words) {
    if(word.length < minLen) {
      continue;
    }
    const full = word.slice(0, maxLen);
    if(!seen.has(full)) {
      seen.add(full);
      tokens.push(full);
      if(tokens.length >= maxTokens) {
        return tokens;
      }
    }
  }

  // Second pass: add only minLen-char (3-char) prefixes; longer prefixes are matched via IDBKeyRange.bound(token, token + '\uffff')
  for(const word of words) {
    if(word.length <= minLen) {
      continue;
    }
    const prefix = word.slice(0, minLen);
    if(!seen.has(prefix)) {
      seen.add(prefix);
      tokens.push(prefix);
      if(tokens.length >= maxTokens) {
        return tokens;
      }
    }
  }

  return tokens;
}

export function extractSearchTokens(message, options = {}, codec) {
  const activeCodec = validateRecordCodec(codec);
  return extractSearchTokensFromText(activeCodec.extractMessageSearchText(message), options);
}

export function extractQueryTokens(query, options = {}) {
  const minLen = options.minLen ?? DEFAULT_MIN_TOKEN_LEN;
  const maxLen = options.maxLen ?? DEFAULT_MAX_TOKEN_LEN;
  const normalized = normalizeSearchText(query);
  if(!normalized) {
    return [];
  }
  const words = splitNormalizedWords(normalized);
  const out = [];
  const seen = new Set();
  for(const word of words) {
    if(word.length < minLen) {
      continue;
    }
    const tok = word.slice(0, maxLen);
    if(!seen.has(tok)) {
      seen.add(tok);
      out.push(tok);
    }
  }
  return out;
}

/**
 * @param {object} message
 * @param {object} [options]
 * @param {number} [options.minDate] Unix timestamp in seconds.
 * @param {number} [options.maxDate] Unix timestamp in seconds.
 * @param {object} [codec]
 */
export function matchesLocalSearch(message, options = {}, codec) {
  if(!message || typeof message !== 'object') {
    return false;
  }
  const activeCodec = validateRecordCodec(codec);
  if(!activeCodec.matchesMessageFilter(message, options)) {
    return false;
  }

  const {query, minDate, maxDate} = options;
  const minDateSeconds = minDate || 0;
  const maxDateSeconds = maxDate || 0;
  const msgDate = message.date || 0;
  if(minDateSeconds > 0 && msgDate < minDateSeconds) {
    return false;
  }
  if(maxDateSeconds > 0 && msgDate > maxDateSeconds) {
    return false;
  }

  if(typeof query === 'string' && query.trim()) {
    const normalizedQuery = normalizeSearchText(query.trim());
    if(normalizedQuery) {
      const normalizedBody = normalizeSearchText(activeCodec.extractMessageSearchText(message));
      if(!normalizedBody) {
        return false;
      }
      if(!normalizedBody.includes(normalizedQuery)) {
        const queryWords = splitNormalizedWords(normalizedQuery);
        if(!queryWords.length) {
          return false;
        }
        for(const word of queryWords) {
          if(!normalizedBody.includes(word)) {
            return false;
          }
        }
      }
    }
  }

  return true;
}

export function computeSearchCountersFromMessages(messages, filters, options = {}, codec) {
  const activeCodec = validateRecordCodec(codec);
  const list = Array.isArray(messages) ? messages : [];
  const filterList = Array.isArray(filters) ? filters : [];
  return filterList.map((filter) => {
    let count = 0;
    for(const message of list) {
      if(matchesLocalSearch(message, Object.assign({}, options, {inputFilter: filter}), activeCodec)) {
        ++count;
      }
    }
    return activeCodec.createEmptySearchCounter(filter, count);
  });
}

export async function executeLocalCacheMessagesPage(db, {peerId, threadId, offsetId = 0, limit = 50} = {}) {
  if(peerId === undefined || peerId === null || limit <= 0) {
    return [];
  }
  await db.ensureSchemaVersion();
  if(typeof db.driver?.getPeerMessagesPage === 'function') {
    const rows = await db.driver.getPeerMessagesPage({peerId, threadId, offsetId, limit});
    return rows.map((row) => row.payload).filter(Boolean);
  }
  let rows = await db.query('messages', {
    where: {peer_id: String(peerId)},
    orderBy: ['date', 'mid'],
    direction: 'desc'
  });
  if(threadId) {
    rows = rows.filter((row) => matchesLocalSearch(row.payload, {threadId}, db.codec));
  }
  if(offsetId) {
    const numericOffset = Number(offsetId);
    rows = rows.filter((row) => Number(row.mid) < numericOffset);
  }
  return rows.slice(0, limit).map((row) => row.payload).filter(Boolean);
}

export async function executeLocalCacheMessageSearch(db, options = {}) {
  const {
    peerId,
    threadId,
    fromPeerId,
    inputFilter,
    savedReaction,
    query,
    minDate,
    maxDate,
    offsetId = 0,
    limit = 50
  } = options;
  const activeCodec = validateRecordCodec(db?.codec);
  await db.ensureSchemaVersion();
  const queryTokens = extractQueryTokens(query);
  let candidateRows;

  if(queryTokens.length && typeof db.driver.getMessagesByToken === 'function') {
    let matchedMap = null;
    for(const token of queryTokens) {
      const rows = await db.driver.getMessagesByToken(token);
      if(!matchedMap) {
        matchedMap = new Map(rows.map((row) => [row.key, row]));
      } else {
        const nextMap = new Map();
        for(const row of rows) {
          if(matchedMap.has(row.key)) {
            nextMap.set(row.key, row);
          }
        }
        matchedMap = nextMap;
      }
      if(!matchedMap.size) {
        break;
      }
    }
    candidateRows = matchedMap ? Array.from(matchedMap.values()) : [];
  } else if(peerId !== undefined && peerId !== null && peerId !== 0) {
    const mediaKinds = activeCodec.getMediaKindsForInputFilter(inputFilter);
    if(mediaKinds && mediaKinds.length === 1 && typeof db.driver.getMessagesByPeerMedia === 'function') {
      candidateRows = await db.driver.getMessagesByPeerMedia(String(peerId), mediaKinds[0]);
    } else {
      candidateRows = await db.query('messages', {where: {peer_id: String(peerId)}});
    }
  } else {
    candidateRows = await db.getAll('messages');
  }

  const matchOptions = {peerId, threadId, fromPeerId, inputFilter, savedReaction, query, minDate, maxDate};
  const matched = [];
  const matchedKeys = new Set();
  const collectMatches = (rows) => {
    for(const row of rows) {
      if(row?.payload && !matchedKeys.has(row.key) && matchesLocalSearch(row.payload, matchOptions, activeCodec)) {
        matchedKeys.add(row.key);
        matched.push(row);
      }
    }
  };
  collectMatches(candidateRows);

  // Token index only matches word prefixes (>= 3 chars). For single-peer searches with a
  // query (e.g. substring inside a filename like "report" in "myreport.pdf" or ".py"),
  // complement with a direct peer scan so filename/substring hits are never missed.
  const hasQuery = typeof query === 'string' && Boolean(query.trim());
  const hasPeerScope = peerId !== undefined && peerId !== null && peerId !== 0;
  if(hasQuery && hasPeerScope && queryTokens.length && matched.length < limit) {
    const peerRows = await db.query('messages', {where: {peer_id: String(peerId)}});
    collectMatches(peerRows);
  }

  matched.sort((a, b) => ((b.date || 0) - (a.date || 0)) || (Number(b.mid) - Number(a.mid)));
  const filtered = offsetId ?
    matched.filter((row) => Number(row.mid) < Number(offsetId)) :
    matched;
  const page = filtered.slice(0, limit).map((row) => row.payload);
  return {
    messages: page,
    totalCount: matched.length,
    hasMore: filtered.length > page.length
  };
}

export function selectMessageKeysToPrune(messages, limits) {
  if(!messages.length) {
    return [];
  }
  const rawProtected = limits?.protectedPeerIds;
  let protectedSet = null;
  if(rawProtected) {
    protectedSet = new Set();
    for(const peerId of rawProtected) {
      if(peerId !== undefined && peerId !== null) {
        protectedSet.add(String(peerId));
      }
    }
    if(!protectedSet.size) {
      protectedSet = null;
    }
  }
  const byPeer = new Map();
  for(const msg of messages) {
    const peerKey = String(msg.peer_id);
    if(protectedSet && protectedSet.has(peerKey)) {
      continue;
    }
    let list = byPeer.get(peerKey);
    if(!list) {
      list = [];
      byPeer.set(peerKey, list);
    }
    list.push(msg);
  }
  if(!byPeer.size) {
    return [];
  }
  const peerRecency = [];
  for(const [peerId, list] of byPeer.entries()) {
    let maxUpdated = 0;
    let maxDate = 0;
    for(const m of list) {
      if(m.updated_at > maxUpdated) maxUpdated = m.updated_at;
      if(m.date > maxDate) maxDate = m.date;
    }
    peerRecency.push({peerId, maxUpdated, maxDate, list});
  }
  peerRecency.sort((a, b) => (b.maxUpdated - a.maxUpdated) || (b.maxDate - a.maxDate));

  const keysToDelete = [];
  const keptMessages = [];
  for(let i = 0; i < peerRecency.length; ++i) {
    const entry = peerRecency[i];
    if(i >= limits.maxMessageChats) {
      for(const m of entry.list) {
        keysToDelete.push(m.key);
      }
    } else {
      entry.list.sort((a, b) => (b.date - a.date) || (Number(b.mid) - Number(a.mid)));
      for(let j = 0; j < entry.list.length; ++j) {
        if(j >= limits.maxMessagesPerChat) {
          keysToDelete.push(entry.list[j].key);
        } else {
          keptMessages.push(entry.list[j]);
        }
      }
    }
  }
  if(limits.maxTotalMessages >= 0 && keptMessages.length > limits.maxTotalMessages) {
    keptMessages.sort((a, b) => (b.updated_at - a.updated_at) || (b.date - a.date));
    for(let i = limits.maxTotalMessages; i < keptMessages.length; ++i) {
      keysToDelete.push(keptMessages[i].key);
    }
  }
  return keysToDelete;
}
