import filterMessagesByInputFilter from '@appManagers/utils/messages/filterMessagesByInputFilter';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import matchUrl from '@lib/richTextProcessor/matchUrl';
import {GENERAL_TOPIC_ID} from '@appManagers/constants';
import {GLOBAL_HISTORY_PEER_ID} from '@appManagers/messages/shared';

const DEFAULT_MAX_TOKENS = 24;
const DEFAULT_MIN_TOKEN_LEN = 3;
const DEFAULT_MAX_TOKEN_LEN = 16;

const FILTER_TO_MEDIA_KINDS = {
  inputMessagesFilterPhotos: ['photo'],
  inputMessagesFilterVideo: ['video'],
  inputMessagesFilterPhotoVideo: ['photo', 'video'],
  inputMessagesFilterDocument: ['doc'],
  inputMessagesFilterUrl: ['url'],
  inputMessagesFilterMusic: ['music'],
  inputMessagesFilterVoice: ['voice'],
  inputMessagesFilterRoundVideo: ['round'],
  inputMessagesFilterRoundVoice: ['round', 'voice'],
  inputMessagesFilterGif: ['gif']
};

export function isOfflineError(error) {
  if(!error) {
    return false;
  }
  const type = typeof error === 'string' ? error : error.type;
  return type === 'OFFLINE' || type === 'REQUEST_TIMEOUT';
}

export async function isManagersOffline(managers) {
  if(typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  try {
    return !!(await managers?.apiManager?.isOffline?.());
  } catch(_err) {
    return false;
  }
}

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

function splitNormalizedWords(normalized) {
  if(!normalized) {
    return [];
  }
  const matches = normalized.match(/[\p{L}\p{N}]+/gu);
  return matches || [];
}

function resolveDocumentType(doc) {
  if(!doc) {
    return undefined;
  }
  if(doc.type) {
    return doc.type;
  }
  const attrs = Array.isArray(doc.attributes) ? doc.attributes : [];
  let isVideo = false;
  let isRound = false;
  let isAnimated = false;
  let isSticker = false;
  let isVoice = false;
  let isAudio = false;
  for(const attr of attrs) {
    if(!attr) continue;
    switch(attr._) {
      case 'documentAttributeSticker':
        isSticker = true;
        break;
      case 'documentAttributeAnimated':
        isAnimated = true;
        break;
      case 'documentAttributeVideo':
        isVideo = true;
        if(attr.pFlags?.round_message || attr.round_message) {
          isRound = true;
        }
        break;
      case 'documentAttributeAudio':
        if(attr.pFlags?.voice || attr.voice) {
          isVoice = true;
        } else {
          isAudio = true;
        }
        break;
    }
  }
  if(isSticker) return 'sticker';
  if(isRound) return 'round';
  if(isAnimated) return 'gif';
  if(isVideo) return 'video';
  if(isVoice) return 'voice';
  if(isAudio) return 'audio';
  if(doc.mime_type === 'application/pdf') return 'pdf';
  return undefined;
}

function extractPollText(value) {
  if(!value) {
    return '';
  }
  if(typeof value === 'string') {
    return value;
  }
  if(typeof value.text === 'string') {
    return value.text;
  }
  return '';
}

export function extractMessageSearchText(message) {
  if(!message || typeof message !== 'object' || message._ === 'messageEmpty') {
    return '';
  }
  const parts = [];
  if(typeof message.message === 'string' && message.message) {
    parts.push(message.message);
  }
  const media = message.media;
  if(media && typeof media === 'object') {
    if(media.document) {
      const doc = media.document;
      if(doc.file_name) {
        parts.push(doc.file_name);
      }
      if(Array.isArray(doc.attributes)) {
        for(const attr of doc.attributes) {
          if(!attr) continue;
          if(attr._ === 'documentAttributeFilename' && attr.file_name) {
            parts.push(attr.file_name);
          } else if(attr._ === 'documentAttributeAudio') {
            if(attr.title) parts.push(attr.title);
            if(attr.performer) parts.push(attr.performer);
          }
        }
      }
    }
    if(media.webpage && media.webpage._ !== 'webPageEmpty') {
      const wp = media.webpage;
      if(wp.title) parts.push(wp.title);
      if(wp.site_name) parts.push(wp.site_name);
      if(wp.url) parts.push(wp.url);
      if(wp.display_url && wp.display_url !== wp.url) parts.push(wp.display_url);
    }
    if(media.poll) {
      const question = extractPollText(media.poll.question);
      if(question) parts.push(question);
      if(Array.isArray(media.poll.answers)) {
        for(const answer of media.poll.answers) {
          const answerText = extractPollText(answer?.text);
          if(answerText) parts.push(answerText);
        }
      }
    }
  }
  return parts.join(' ');
}

export function extractSearchTokens(message, options = {}) {
  const maxTokens = options.maxTokens ?? DEFAULT_MAX_TOKENS;
  const minLen = options.minLen ?? DEFAULT_MIN_TOKEN_LEN;
  const maxLen = options.maxLen ?? DEFAULT_MAX_TOKEN_LEN;
  const rawText = extractMessageSearchText(message);
  if(!rawText) {
    return [];
  }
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

function messageHasUrl(message) {
  const entities = message.totalEntities || message.entities;
  if(Array.isArray(entities)) {
    for(const entity of entities) {
      if(entity && (entity._ === 'messageEntityUrl' || entity._ === 'messageEntityTextUrl')) {
        return true;
      }
    }
  }
  return !!(typeof message.message === 'string' && message.message && matchUrl(message.message));
}

export function classifyMessageMediaKind(message) {
  if(!message || typeof message !== 'object' || message._ === 'messageEmpty') {
    return null;
  }
  const media = message.media;
  if(message._ === 'message' && media && !media.ttl_seconds) {
    if(media._ === 'messageMediaPhoto') {
      return 'photo';
    }
    if(media._ === 'messageMediaDocument' && media.document) {
      const docType = resolveDocumentType(media.document);
      if(docType === 'video') return 'video';
      if(docType === 'round') return 'round';
      if(docType === 'gif') return 'gif';
      if(docType === 'voice') return 'voice';
      if(docType === 'audio') return 'music';
      if(docType === 'sticker') return null;
      return 'doc';
    }
    if(media._ === 'messageMediaWebPage' && media.webpage?._ !== 'webPageEmpty') {
      return 'url';
    }
  }
  if(message._ === 'message' && messageHasUrl(message)) {
    return 'url';
  }
  if(message.pFlags?.pinned) {
    return 'pinned';
  }
  return null;
}

export function getMediaKindsForInputFilter(inputFilter) {
  const filterName = typeof inputFilter === 'string' ? inputFilter : inputFilter?._;
  if(!filterName || filterName === 'inputMessagesFilterEmpty') {
    return null;
  }
  return FILTER_TO_MEDIA_KINDS[filterName] || null;
}

export function extractMessageThreadId(message) {
  if(!message || typeof message !== 'object') {
    return 0;
  }
  if(message.saved_peer_id) {
    return getPeerId(message.saved_peer_id) || 0;
  }
  const replyTo = message.reply_to;
  if(replyTo?._ === 'messageReplyHeader') {
    if(replyTo.reply_to_top_id) {
      return replyTo.reply_to_top_id;
    }
    if(replyTo.pFlags?.forum_topic && replyTo.reply_to_msg_id) {
      return replyTo.reply_to_msg_id;
    }
  }
  if(message._ === 'messageService' && message.action?._ === 'messageActionTopicCreate') {
    return message.mid ?? message.id ?? 0;
  }
  return 0;
}

function normalizeTimestampSeconds(ts) {
  if(!ts || typeof ts !== 'number') {
    return 0;
  }
  return ts > 1e11 ? Math.floor(ts / 1000) : ts;
}

function messageMatchesThread(message, threadId, options = {}) {
  const target = String(threadId);
  const extracted = extractMessageThreadId(message);
  if(extracted && String(extracted) === target) {
    return true;
  }
  const replyTo = message.reply_to;
  if(replyTo?._ === 'messageReplyHeader') {
    if(replyTo.reply_to_top_id && String(replyTo.reply_to_top_id) === target) {
      return true;
    }
    if(replyTo.reply_to_msg_id && String(replyTo.reply_to_msg_id) === target) {
      return true;
    }
  }
  if(String(message.mid ?? message.id) === target) {
    return true;
  }
  if(options.isForum && Number(threadId) === GENERAL_TOPIC_ID && !extracted) {
    return true;
  }
  return false;
}

function prepareMessageForInputFilter(message) {
  const needsEntities = message._ === 'message' && !Array.isArray(message.totalEntities);
  const needsPFlags = !message.pFlags;
  const doc = message.media?._ === 'messageMediaDocument' ? message.media.document : undefined;
  const needsDocType = doc && !doc.type && resolveDocumentType(doc) !== undefined;
  if(!needsEntities && !needsPFlags && !needsDocType) {
    return message;
  }
  const patched = Object.assign({}, message);
  if(needsPFlags) {
    patched.pFlags = {};
  }
  if(needsEntities) {
    patched.totalEntities = Array.isArray(message.entities) ? message.entities : [];
  }
  if(needsDocType) {
    patched.media = Object.assign({}, message.media, {
      document: Object.assign({}, doc, {type: resolveDocumentType(doc)})
    });
  }
  return patched;
}

export function matchesLocalSearch(message, options = {}) {
  if(!message || typeof message !== 'object' || message._ === 'messageEmpty') {
    return false;
  }

  const {
    query,
    peerId,
    threadId,
    fromPeerId,
    inputFilter,
    savedReaction,
    minDate,
    maxDate,
    isForum,
    isBotforum
  } = options;

  if(peerId !== undefined && peerId !== null && peerId !== 0) {
    const msgPeerId = message.peerId ?? (message.peer_id ? getPeerId(message.peer_id) : undefined);
    if(msgPeerId === undefined || String(msgPeerId) !== String(peerId)) {
      return false;
    }
  }

  if(threadId !== undefined && threadId !== null && threadId !== 0) {
    if(!messageMatchesThread(message, threadId, {isForum, isBotforum})) {
      return false;
    }
  }

  if(fromPeerId !== undefined && fromPeerId !== null && fromPeerId !== 0) {
    const msgFromId = message.fromId ?? (message.from_id ? getPeerId(message.from_id) : message.peerId);
    if(msgFromId === undefined || String(msgFromId) !== String(fromPeerId)) {
      return false;
    }
  }

  const minSec = normalizeTimestampSeconds(minDate);
  const maxSec = normalizeTimestampSeconds(maxDate);
  const msgDate = message.date || 0;
  if(minSec > 0 && msgDate < minSec) {
    return false;
  }
  if(maxSec > 0 && msgDate > maxSec) {
    return false;
  }

  const filterName = typeof inputFilter === 'string' ? inputFilter : inputFilter?._;
  if((filterName && filterName !== 'inputMessagesFilterEmpty') || (savedReaction && savedReaction.length)) {
    const effectiveFilter = filterName || 'inputMessagesFilterEmpty';
    if(effectiveFilter === 'inputMessagesFilterGif') {
      if(classifyMessageMediaKind(message) !== 'gif') {
        return false;
      }
    } else {
      const safeMsg = prepareMessageForInputFilter(message);
      const matched = filterMessagesByInputFilter({
        inputFilter: effectiveFilter,
        messages: [safeMsg],
        limit: 1,
        savedReaction
      });
      if(!matched.length) {
        return false;
      }
    }
  }

  if(typeof query === 'string' && query.trim()) {
    const normalizedQuery = normalizeSearchText(query.trim());
    if(normalizedQuery) {
      const normalizedBody = normalizeSearchText(extractMessageSearchText(message));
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

export function computeSearchCountersFromMessages(messages, filters, options = {}) {
  const list = Array.isArray(messages) ? messages : [];
  const filterList = Array.isArray(filters) ? filters : [];
  return filterList.map((filter) => {
    let count = 0;
    for(const message of list) {
      if(matchesLocalSearch(message, Object.assign({}, options, {inputFilter: filter}))) {
        ++count;
      }
    }
    return {
      _: 'messages.searchCounter',
      pFlags: {},
      filter,
      count
    };
  });
}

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
    let latestMessage = null;
    for(let i = records.length - 1; i >= 0; --i) {
      const record = records[i];
      if(!record?.payload) continue;
      if(record.type === 'messageDeletion' && record.payload.message) {
        const msg = record.payload.message;
        latestMessage ||= msg;
        if(!matchedSnapshot && matchesLocalSearch(msg, options)) {
          matchedSnapshot = msg;
        }
      } else if(record.type === 'messageEdit') {
        if(record.payload.after) {
          latestMessage ||= record.payload.after;
          if(!matchedSnapshot && matchesLocalSearch(record.payload.after, options)) {
            matchedSnapshot = record.payload.after;
          }
        }
        if(record.payload.before && !matchedSnapshot && matchesLocalSearch(record.payload.before, options)) {
          matchedSnapshot = record.payload.before;
        }
      }
    }
    const candidate = matchedSnapshot;
    if(candidate) {
      const dedupKey = `${candidate.peerId}_${candidate.mid ?? candidate.id}`;
      if(!seen.has(dedupKey)) {
        seen.add(dedupKey);
        matched.push(candidate);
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
          if(matchesLocalSearch(msg, matchOptions)) {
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
          if(matchesLocalSearch(msg, matchOptions)) {
            addMessage(msg, false);
          }
        }
      }
    }
  }

  // 2. LocalCacheDb matches
  const dbMessages = Array.isArray(dbResult) ? dbResult : (dbResult?.messages || []);
  for(const msg of dbMessages) {
    if(matchesLocalSearch(msg, matchOptions)) {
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
    rows = rows.filter((row) => matchesLocalSearch(row.payload, {threadId}));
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
    const mediaKinds = getMediaKindsForInputFilter(inputFilter);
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
      if(row?.payload && !matchedKeys.has(row.key) && matchesLocalSearch(row.payload, matchOptions)) {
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

