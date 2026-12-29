import userPreferences from '@lib/userPreferences';

const PREFS_NAMESPACE = 'recentForwardLists';
export const MAX_RECENT_FORWARD_LISTS = 8;

function readStoredLists(storage) {
  const raw = userPreferences.getNamespace(PREFS_NAMESPACE, {
    fallback: [],
    storage
  });
  return Array.isArray(raw) ? raw : [];
}

function writeStoredLists(lists, storage) {
  userPreferences.setNamespace(PREFS_NAMESPACE, lists, {storage});
}

function normalizeRecipientItem(item) {
  if(!item || typeof item !== 'object') {
    return null;
  }
  if(item.peerId === undefined || item.peerId === null || item.peerId === '') {
    return null;
  }
  const peerId = Number(item.peerId);
  if(!Number.isFinite(peerId) || peerId === 0) {
    return null;
  }
  const hasThreadId = item.threadId !== undefined && item.threadId !== null && item.threadId !== '';
  const threadId = hasThreadId ? Number(item.threadId) : undefined;
  const validThreadId = hasThreadId && Number.isFinite(threadId);
  const key = String(item.key || (validThreadId ? `${peerId}_${threadId}` : peerId));
  return {
    key,
    peerId,
    ...(validThreadId ? {threadId} : {})
  };
}

function normalizeRecipientItems(items) {
  if(!Array.isArray(items)) {
    return [];
  }
  const seen = new Set();
  const normalized = [];
  for(const rawItem of items) {
    const item = normalizeRecipientItem(rawItem);
    if(!item || seen.has(item.key)) {
      continue;
    }
    seen.add(item.key);
    normalized.push(item);
  }
  return normalized;
}

export function canonicalizeRecentForwardListId(items) {
  const normalized = normalizeRecipientItems(items);
  return normalized.map((item) => item.key).sort().join(',');
}

function normalizeStoredList(entry) {
  if(!entry || typeof entry !== 'object') {
    return null;
  }
  const items = normalizeRecipientItems(entry.items);
  if(items.length < 2) {
    return null;
  }
  const id = canonicalizeRecentForwardListId(items);
  return {
    id,
    items,
    updatedAt: Number.isFinite(entry.updatedAt) ? entry.updatedAt : 0,
    useCount: Number.isFinite(entry.useCount) && entry.useCount > 0 ? Math.floor(entry.useCount) : 1
  };
}

export function getRecentForwardLists(options = {}) {
  const raw = readStoredLists(options.storage);
  const byId = new Map();
  for(const entry of raw) {
    const normalized = normalizeStoredList(entry);
    if(!normalized) {
      continue;
    }
    const existing = byId.get(normalized.id);
    if(!existing || normalized.updatedAt > existing.updatedAt) {
      byId.set(normalized.id, normalized);
    }
  }
  const lists = [...byId.values()];
  lists.sort((a, b) => b.updatedAt - a.updatedAt);
  return lists.slice(0, MAX_RECENT_FORWARD_LISTS);
}

export function recordRecentForwardList(selectedItems, options = {}) {
  const items = normalizeRecipientItems(selectedItems);
  const existing = getRecentForwardLists(options);
  if(items.length < 2) {
    return existing;
  }
  const id = canonicalizeRecentForwardListId(items);
  const match = existing.find((entry) => entry.id === id);
  const updatedAt = typeof options.now === 'number' ? options.now : Date.now();
  const nextEntry = {
    id,
    items,
    updatedAt,
    useCount: match ? match.useCount + 1 : 1
  };
  const next = [
    nextEntry,
    ...existing.filter((entry) => entry.id !== id)
  ].slice(0, MAX_RECENT_FORWARD_LISTS);
  writeStoredLists(next, options.storage);
  return next;
}

export function removeRecentForwardList(listId, options = {}) {
  const targetId = String(listId || '');
  const existing = getRecentForwardLists(options);
  const next = existing.filter((entry) => entry.id !== targetId);
  writeStoredLists(next, options.storage);
  return next;
}

export function isRecentForwardListSelected(list, selectedItems) {
  const rawItems = Array.isArray(list) ? list : list?.items;
  const listItems = normalizeRecipientItems(rawItems);
  if(!listItems.length) {
    return false;
  }
  const selectedKeys = new Set(normalizeRecipientItems(selectedItems).map((item) => item.key));
  return listItems.every((item) => selectedKeys.has(item.key));
}

export function toggleRecentForwardListSelection(currentSelected, listItems) {
  const current = Array.isArray(currentSelected) ? currentSelected.slice() : [];
  const rawItems = Array.isArray(listItems) ? listItems : listItems?.items;
  const targetItems = normalizeRecipientItems(rawItems);
  if(!targetItems.length) {
    return current;
  }
  if(isRecentForwardListSelected(targetItems, current)) {
    const removeKeys = new Set(targetItems.map((item) => item.key));
    return current.filter((item) => {
      const normalized = normalizeRecipientItem(item);
      return !normalized || !removeKeys.has(normalized.key);
    });
  }
  const seen = new Set();
  const merged = [];
  for(const item of current) {
    const normalized = normalizeRecipientItem(item);
    const key = normalized ? normalized.key : String(item?.key ?? '');
    if(key && seen.has(key)) {
      continue;
    }
    if(key) {
      seen.add(key);
    }
    merged.push(item);
  }
  for(const item of targetItems) {
    if(seen.has(item.key)) {
      continue;
    }
    seen.add(item.key);
    merged.push({...item});
  }
  return merged;
}
