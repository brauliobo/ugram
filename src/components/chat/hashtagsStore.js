import userPreferences from '@lib/userPreferences';
import apiManagerProxy from '@lib/apiManagerProxy';
import backend from '@backend';

export const RECENT_HASHTAGS_NAMESPACE = 'recentHashtags';
export const MAX_RECENT_HASHTAGS = 100;
export const DEFAULT_MATCH_LIMIT = 20;
const MAX_HASHTAG_LENGTH = 128;
const MAX_HISTORY_MESSAGES_SCAN = 200;

// Matches Unicode hashtags preceded by start-of-string or a non-word/non-URL boundary.
// Rejects bare `#`, markdown headings like `##heading`, mid-word `foo#bar`, and `color:#ff00aa`.
const HASHTAG_EXTRACT_REG_EXP = /(?<![\p{L}\p{N}_:/\\#])#([\p{L}\p{N}\p{M}_]+)/gu;
const VALID_HASHTAG_BODY_REG_EXP = /^[\p{L}\p{N}\p{M}_]+$/u;
const HASHTAG_CHAR_REG_EXP = /[\p{L}\p{N}\p{M}_]/u;

/**
 * Normalizes a hashtag (with or without leading `#`) into a case- and diacritic-insensitive
 * NFKD lookup key (e.g. `#Fotoproteção` -> `fotoprotecao`, `#Ômega3` -> `omega3`).
 */
export function normalizeHashtagKey(tag) {
  if(typeof tag !== 'string') {
    return '';
  }
  return tag
    .replace(/^#+/, '')
    .trim()
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();
}

function cleanHashtagBody(tag) {
  if(typeof tag !== 'string') {
    return '';
  }
  const stripped = tag.trim().replace(/^#/, '').normalize('NFC');
  if(!stripped || stripped.length > MAX_HASHTAG_LENGTH) {
    return '';
  }
  if(!VALID_HASHTAG_BODY_REG_EXP.test(stripped)) {
    return '';
  }
  if(!normalizeHashtagKey(stripped)) {
    return '';
  }
  return stripped;
}

function deduplicateTags(tags, limit = Infinity) {
  const seen = new Set();
  const out = [];
  for(const raw of tags) {
    const clean = cleanHashtagBody(raw);
    if(!clean) {
      continue;
    }
    const key = normalizeHashtagKey(clean);
    if(!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(clean);
    if(out.length >= limit) {
      break;
    }
  }
  return out;
}

/**
 * Extracts valid Unicode hashtags from free text without the leading `#`,
 * preserving original casing and deduplicating case/diacritic-insensitively.
 */
export function extractHashtagsFromText(text) {
  if(typeof text !== 'string' || !text.includes('#')) {
    return [];
  }
  const found = [];
  HASHTAG_EXTRACT_REG_EXP.lastIndex = 0;
  let match;
  while((match = HASHTAG_EXTRACT_REG_EXP.exec(text)) !== null) {
    const body = cleanHashtagBody(match[1]);
    if(body) {
      found.push(body);
    }
  }
  return deduplicateTags(found);
}

/**
 * Extracts hashtags already present in composer text while excluding the active
 * incomplete `#token` around `caretPos`.
 */
export function extractComposerHashtags(fullText, caretPos) {
  if(typeof fullText !== 'string' || !fullText.includes('#')) {
    return [];
  }
  const pos = Number.isInteger(caretPos) && caretPos >= 0 ?
    Math.min(caretPos, fullText.length) :
    fullText.length;

  let tokenStart = pos;
  while(tokenStart > 0 && HASHTAG_CHAR_REG_EXP.test(fullText[tokenStart - 1])) {
    tokenStart -= 1;
  }

  let masked = fullText;
  if(tokenStart > 0 && fullText[tokenStart - 1] === '#') {
    const hashIndex = tokenStart - 1;
    let tokenEnd = pos;
    while(tokenEnd < fullText.length && HASHTAG_CHAR_REG_EXP.test(fullText[tokenEnd])) {
      tokenEnd += 1;
    }
    masked = fullText.slice(0, hashIndex) + ' ' + fullText.slice(tokenEnd);
  }

  return extractHashtagsFromText(masked);
}

/**
 * Returns persisted recent hashtags (without leading `#`), newest first,
 * preserving original casing and deduplicated case/diacritic-insensitively.
 */
export function getRecentHashtags(options = {}) {
  const stored = userPreferences.getNamespace(RECENT_HASHTAGS_NAMESPACE, {
    fallback: [],
    storage: options.storage
  });
  if(!Array.isArray(stored) || !stored.length) {
    return [];
  }
  return deduplicateTags(stored, MAX_RECENT_HASHTAGS);
}

/**
 * Extracts/normalizes hashtags from a message string or array of tags, moves them
 * to the front (keeping latest casing), deduplicates by NFKD lowercase key,
 * caps at `MAX_RECENT_HASHTAGS`, and persists via `userPreferences`.
 */
export function recordRecentHashtags(textOrTags, options = {}) {
  const existing = getRecentHashtags(options);
  let incoming = [];

  if(typeof textOrTags === 'string') {
    incoming = extractHashtagsFromText(textOrTags);
  } else if(Array.isArray(textOrTags)) {
    const collected = [];
    for(const item of textOrTags) {
      if(typeof item !== 'string') {
        continue;
      }
      const trimmed = item.trim();
      if(!trimmed) {
        continue;
      }
      const direct = cleanHashtagBody(trimmed);
      if(direct) {
        collected.push(direct);
      } else {
        collected.push(...extractHashtagsFromText(trimmed));
      }
    }
    incoming = deduplicateTags(collected);
  }

  if(!incoming.length) {
    return existing;
  }

  const next = deduplicateTags([...incoming, ...existing], MAX_RECENT_HASHTAGS);
  userPreferences.setNamespace(RECENT_HASHTAGS_NAMESPACE, next, {
    storage: options.storage
  });
  return next;
}

/**
 * Removes a matching hashtag (case/diacritic-insensitively) from persisted recent hashtags.
 */
export function removeRecentHashtag(tag, options = {}) {
  const existing = getRecentHashtags(options);
  const targetKey = normalizeHashtagKey(tag);
  if(!targetKey) {
    return existing;
  }
  const next = existing.filter((item) => normalizeHashtagKey(item) !== targetKey);
  if(next.length !== existing.length) {
    userPreferences.setNamespace(RECENT_HASHTAGS_NAMESPACE, next, {
      storage: options.storage
    });
  }
  return next;
}

/**
 * Matches candidates against `query` (with or without leading `#`).
 * CRITICAL: returns `[]` when `query` has fewer than 1 character after `#`.
 * Matches case-insensitively and diacritic/NFKD-insensitively, ranking prefix
 * matches ahead of mid-word substring matches and preserving recency order within each bucket.
 */
export function matchHashtags(query, candidates, {limit = DEFAULT_MATCH_LIMIT} = {}) {
  if(typeof query !== 'string' || !Array.isArray(candidates) || !candidates.length) {
    return [];
  }
  const rawBody = query.replace(/^#/, '');
  if(rawBody.length < 1 || !VALID_HASHTAG_BODY_REG_EXP.test(rawBody)) {
    return [];
  }
  const needle = normalizeHashtagKey(rawBody);
  if(!needle.length) {
    return [];
  }

  const uniqueCandidates = deduplicateTags(candidates);
  const prefixMatches = [];
  const substringMatches = [];

  for(const candidate of uniqueCandidates) {
    const key = normalizeHashtagKey(candidate);
    if(key.startsWith(needle)) {
      prefixMatches.push(candidate);
    } else if(key.includes(needle)) {
      substringMatches.push(candidate);
    }
  }

  const maxResults = Number.isFinite(limit) && limit > 0 ? limit : DEFAULT_MATCH_LIMIT;
  return [...prefixMatches, ...substringMatches].slice(0, maxResults);
}

/**
 * Synchronously collects hashtags from the currently open chat's locally cached
 * messages (rendered bubbles, history storage, and apiManagerProxy mirrors).
 * Never triggers network RPCs.
 */
export function collectChatHistoryHashtags(chat, maxMessages = MAX_HISTORY_MESSAGES_SCAN) {
  if(!chat) {
    return [];
  }
  const seenMids = new Set();
  const collected = [];
  let scanned = 0;

  const inspectMessage = (message) => {
    if(!message || typeof message.message !== 'string' || !message.message.includes('#')) {
      return;
    }
    const tags = extractHashtagsFromText(message.message);
    if(tags.length) {
      collected.push(...tags);
    }
  };

  const visitMid = (key, lookup) => {
    if(scanned >= maxMessages || seenMids.has(key)) {
      return;
    }
    seenMids.add(key);
    scanned += 1;
    try {
      inspectMessage(lookup());
    } catch(_err) {
      // Ignore missing/uninitialized local message cache entries.
    }
  };

  try {
    const rendered = chat.bubbles?.getRenderedHistory?.('desc');
    if(Array.isArray(rendered)) {
      for(const fullMid of rendered) {
        if(scanned >= maxMessages) {
          break;
        }
        visitMid(`rendered:${fullMid}`, () => chat.getMessage?.(fullMid));
      }
    }
  } catch(_err) {
    // Ignore when bubbles are not yet initialized.
  }

  try {
    const historyStorage = chat.getHistoryStorage?.();
    const slices = historyStorage?.history?.slices;
    if(Array.isArray(slices)) {
      for(const slice of slices) {
        if(scanned >= maxMessages) {
          break;
        }
        if(!Array.isArray(slice)) {
          continue;
        }
        for(const mid of slice) {
          if(scanned >= maxMessages) {
            break;
          }
          visitMid(`mid:${mid}`, () => chat.getMessage?.(mid));
        }
      }
    }
  } catch(_err) {
    // Ignore uninitialized history storage.
  }

  try {
    const storageKey = chat.messagesStorageKey ||
      (chat.peerId ? backend.messages.peekHistoryMessagesStorageKey(chat.peerId) : undefined);
    const cache = storageKey ? apiManagerProxy.mirrors?.messages?.[storageKey] : undefined;
    if(cache && typeof cache === 'object') {
      const mids = Object.keys(cache)
        .map((mid) => Number(mid))
        .filter((mid) => Number.isFinite(mid))
        .sort((a, b) => b - a);
      for(const mid of mids) {
        if(scanned >= maxMessages) {
          break;
        }
        visitMid(`mid:${mid}`, () => cache[mid]);
      }
    }
  } catch(_err) {
    // Ignore when apiManagerProxy mirrors are unavailable (e.g. unit tests).
  }

  return deduplicateTags(collected);
}
