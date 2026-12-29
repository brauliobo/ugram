const STORAGE_KEY = 'ugram:perTargetActionPrefs:v1';
const MAX_ENTRIES_PER_ACTION = 200;

function readStore(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if(!storage || typeof storage.getItem !== 'function') {
    return {};
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if(!raw) {
      return {};
    }
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch(_error) {
    return {};
  }
}

function writeStore(store, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if(!storage || typeof storage.setItem !== 'function') {
    return;
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch(_error) {}
}

export function normalizeTargetKeys(targets) {
  const list = Array.isArray(targets) ? targets : (targets === undefined || targets === null ? [] : [targets]);
  const normalized = [...new Set(
    list
      .map((item) => (item === undefined || item === null ? '' : String(item).trim()))
      .filter(Boolean)
  )];
  normalized.sort();
  return normalized;
}

export function makeCompositeTargetKey(targets) {
  const keys = normalizeTargetKeys(targets);
  return keys.length ? keys.join(',') : '';
}

function pruneBucket(bucket) {
  const entries = Object.entries(bucket);
  if(entries.length <= MAX_ENTRIES_PER_ACTION) {
    return bucket;
  }
  entries.sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
  return Object.fromEntries(entries.slice(0, MAX_ENTRIES_PER_ACTION));
}

export function saveTargetActionPrefs(action, targets, prefs, options = {}) {
  const actionKey = typeof action === 'string' ? action.trim() : '';
  const keys = normalizeTargetKeys(targets);
  if(!actionKey || !keys.length || !prefs || typeof prefs !== 'object') {
    return;
  }
  const storage = options.storage;
  const store = readStore(storage);
  const bucket = store[actionKey] && typeof store[actionKey] === 'object' ? {...store[actionKey]} : {};
  const now = Date.now();
  const payload = {...prefs, updatedAt: now};

  const compositeKey = keys.join(',');
  bucket[compositeKey] = payload;
  if(keys.length > 1) {
    for(const singleKey of keys) {
      bucket[singleKey] = payload;
    }
  }

  store[actionKey] = pruneBucket(bucket);
  writeStore(store, storage);
}

export function getTargetActionPrefs(action, targets, options = {}) {
  const actionKey = typeof action === 'string' ? action.trim() : '';
  const keys = normalizeTargetKeys(targets);
  if(!actionKey || !keys.length) {
    return null;
  }
  const store = readStore(options.storage);
  const bucket = store[actionKey];
  if(!bucket || typeof bucket !== 'object') {
    return null;
  }

  const compositeKey = keys.join(',');
  if(bucket[compositeKey] && typeof bucket[compositeKey] === 'object') {
    const {updatedAt: _updatedAt, ...rest} = bucket[compositeKey];
    return rest;
  }

  // Fallback for multi-select: pick most recently saved preference among selected targets
  let best = null;
  for(const singleKey of keys) {
    const entry = bucket[singleKey];
    if(entry && typeof entry === 'object' && (!best || (entry.updatedAt || 0) > (best.updatedAt || 0))) {
      best = entry;
    }
  }
  if(!best) {
    return null;
  }
  const {updatedAt: _updatedAt, ...rest} = best;
  return rest;
}
