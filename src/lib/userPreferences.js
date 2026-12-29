import getDeepProperty from '@helpers/object/getDeepProperty';
import setDeepProperty, {joinDeepPath, splitDeepPath} from '@helpers/object/setDeepProperty';

export const USER_PREFERENCES_STORAGE_KEY = 'ugram:userPreferences:v1';
const ENVELOPE_VERSION = 1;
const MAX_SETTING_VALUE_BYTES = 64 * 1024;
const EXCLUDED_SETTING_ROOTS = new Set(['passcode']);

// Key UI settings that should migrate from IndexedDB to synchronous local backing
// when an existing user already has a non-default value stored in commonStateStorage.
export const MIGRATABLE_UI_SETTING_PATHS = [
  ['showArchiveInChatList'],
  ['tabsInSidebar'],
  ['theme'],
  ['defaultInterfaceScale'],
  ['interfaceScale'],
  ['fontFamily'],
  ['systemAccentColor'],
  ['showPeerIds'],
  ['messagesTextSize']
];

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function createEmptyEnvelope() {
  return {
    version: ENVELOPE_VERSION,
    revision: 0,
    settings: {},
    namespaces: {}
  };
}

function normalizePath(path) {
  if(Array.isArray(path)) {
    return path.map((segment) => String(segment)).filter(Boolean);
  }
  if(typeof path === 'string' && path.length) {
    return splitDeepPath(path).filter(Boolean);
  }
  return [];
}

function cloneJsonValue(value, maxBytes = Infinity) {
  if(value === undefined || typeof value === 'function' || typeof value === 'symbol') {
    return {ok: false, value: undefined};
  }
  try {
    const serialized = JSON.stringify(value);
    if(typeof serialized !== 'string' || serialized.length > maxBytes) {
      return {ok: false, value: undefined};
    }
    return {ok: true, value: JSON.parse(serialized)};
  } catch(_err) {
    return {ok: false, value: undefined};
  }
}

export function arePreferenceValuesEqual(a, b) {
  if(Object.is(a, b)) {
    return true;
  }
  if(typeof a !== typeof b || a === null || b === null || typeof a !== 'object') {
    return false;
  }
  if(Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  if(Array.isArray(a)) {
    if(a.length !== b.length) {
      return false;
    }
    for(let i = 0; i < a.length; ++i) {
      if(!arePreferenceValuesEqual(a[i], b[i])) {
        return false;
      }
    }
    return true;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if(keysA.length !== keysB.length) {
    return false;
  }
  for(const key of keysA) {
    if(!Object.prototype.hasOwnProperty.call(b, key) || !arePreferenceValuesEqual(a[key], b[key])) {
      return false;
    }
  }
  return true;
}

function isStrictPrefix(prefix, target) {
  if(prefix.length >= target.length) {
    return false;
  }
  for(let i = 0; i < prefix.length; ++i) {
    if(prefix[i] !== target[i]) {
      return false;
    }
  }
  return true;
}

function normalizeEnvelope(parsed) {
  if(!isPlainObject(parsed)) {
    return createEmptyEnvelope();
  }
  return {
    version: ENVELOPE_VERSION,
    revision: Number.isFinite(parsed.revision) && parsed.revision >= 0 ? parsed.revision : 0,
    settings: isPlainObject(parsed.settings) ? parsed.settings : {},
    namespaces: isPlainObject(parsed.namespaces) ? parsed.namespaces : {}
  };
}

function safeParseJson(raw) {
  if(typeof raw !== 'string' || !raw.length) {
    return undefined;
  }
  try {
    return JSON.parse(raw);
  } catch(_err) {
    return undefined;
  }
}

function getValueAtPath(root, path) {
  if(!path.length) {
    return {found: true, value: root};
  }
  let current = root;
  for(let i = 0; i < path.length; ++i) {
    if(!isPlainObject(current) || !Object.prototype.hasOwnProperty.call(current, path[i])) {
      return {found: false, value: undefined};
    }
    current = current[path[i]];
  }
  return {found: true, value: current};
}

export function createUserPreferencesStore(options = {}) {
  const storageKey = options.storageKey || USER_PREFERENCES_STORAGE_KEY;
  const getNow = options.now || (() => Date.now());
  const defaultStorage = options.storage;
  const defaultEventTarget = options.eventTarget;

  let memoryEnvelope = createEmptyEnvelope();
  let lastRevision = 0;
  let lastUpdatedAt = 0;
  const settingsListeners = new Set();
  const namespaceListeners = new Map();
  let storageEventBound = false;

  const resolveStorage = (overrideStorage) => {
    if(overrideStorage !== undefined) {
      return overrideStorage;
    }
    if(defaultStorage !== undefined) {
      return defaultStorage;
    }
    return typeof localStorage !== 'undefined' ? localStorage : null;
  };

  const resolveEventTarget = () => {
    if(defaultEventTarget !== undefined) {
      return defaultEventTarget;
    }
    return typeof window !== 'undefined' ? window : null;
  };

  const readEnvelope = (overrideStorage) => {
    const storage = resolveStorage(overrideStorage);
    if(!storage || typeof storage.getItem !== 'function') {
      return normalizeEnvelope(cloneJsonValue(memoryEnvelope).value);
    }
    try {
      const raw = storage.getItem(storageKey);
      if(!raw) {
        return createEmptyEnvelope();
      }
      const parsed = normalizeEnvelope(JSON.parse(raw));
      if(parsed.revision > lastRevision) {
        lastRevision = parsed.revision;
      }
      return parsed;
    } catch(_err) {
      return normalizeEnvelope(cloneJsonValue(memoryEnvelope).value);
    }
  };

  const writeEnvelope = (envelope, overrideStorage) => {
    memoryEnvelope = normalizeEnvelope(cloneJsonValue(envelope).value);
    const storage = resolveStorage(overrideStorage);
    if(!storage || typeof storage.setItem !== 'function') {
      return false;
    }
    try {
      storage.setItem(storageKey, JSON.stringify(envelope));
      return true;
    } catch(_err) {
      return false;
    }
  };

  const nextStamp = (envelope) => {
    const rev = Math.max(envelope.revision || 0, lastRevision) + 1;
    const updatedAt = Math.max(getNow(), lastUpdatedAt);
    lastRevision = rev;
    lastUpdatedAt = updatedAt;
    envelope.revision = rev;
    return {rev, updatedAt};
  };

  const getSortedSettingsEntriesFromEnvelope = (envelope) => {
    const entries = [];
    for(const [pathKey, record] of Object.entries(envelope.settings)) {
      if(!isPlainObject(record)) {
        continue;
      }
      const path = normalizePath(record.path || pathKey);
      if(!path.length || EXCLUDED_SETTING_ROOTS.has(path[0])) {
        continue;
      }
      entries.push({
        pathKey,
        path,
        value: record.value,
        rev: Number.isFinite(record.rev) ? record.rev : 0,
        updatedAt: Number.isFinite(record.updatedAt) ? record.updatedAt : 0
      });
    }
    entries.sort((a, b) => a.rev - b.rev || a.updatedAt - b.updatedAt);
    return entries;
  };

  const notifySettings = (source, overrideStorage) => {
    if(!settingsListeners.size) {
      return;
    }
    const entries = getSortedSettingsEntriesFromEnvelope(readEnvelope(overrideStorage));
    const payload = {source, entries};
    [...settingsListeners].forEach((listener) => listener(payload));
  };

  const notifyNamespace = (name, value, source) => {
    const listeners = namespaceListeners.get(name);
    if(!listeners || !listeners.size) {
      return;
    }
    const payload = {name, value, source};
    [...listeners].forEach((listener) => listener(payload));
  };

  const handleStorageEvent = (event) => {
    if(!event || (event.key !== null && event.key !== storageKey)) {
      return;
    }
    const envelope = readEnvelope();
    notifySettings('storage');
    for(const [name] of namespaceListeners) {
      const record = envelope.namespaces[name];
      const cloned = record ? cloneJsonValue(record.value).value : undefined;
      notifyNamespace(name, cloned, 'storage');
    }
  };

  const ensureStorageListener = () => {
    if(storageEventBound) {
      return;
    }
    const target = resolveEventTarget();
    if(!target || typeof target.addEventListener !== 'function') {
      return;
    }
    target.addEventListener('storage', handleStorageEvent);
    storageEventBound = true;
  };

  const maybeReleaseStorageListener = () => {
    if(!storageEventBound || settingsListeners.size > 0 || namespaceListeners.size > 0) {
      return;
    }
    const target = resolveEventTarget();
    if(target && typeof target.removeEventListener === 'function') {
      target.removeEventListener('storage', handleStorageEvent);
    }
    storageEventBound = false;
  };

  const getSavedSettingsEntries = (opts = {}) => {
    return getSortedSettingsEntriesFromEnvelope(readEnvelope(opts.storage));
  };

  const getSetting = (path, opts = {}) => {
    const normalized = normalizePath(path);
    if(!normalized.length || EXCLUDED_SETTING_ROOTS.has(normalized[0])) {
      return undefined;
    }
    const envelope = readEnvelope(opts.storage);
    const pathKey = joinDeepPath(...normalized);
    const record = envelope.settings[pathKey];
    if(!isPlainObject(record)) {
      return undefined;
    }
    const cloned = cloneJsonValue(record.value);
    return {
      path: normalized,
      value: cloned.ok ? cloned.value : record.value,
      rev: Number.isFinite(record.rev) ? record.rev : 0,
      updatedAt: Number.isFinite(record.updatedAt) ? record.updatedAt : 0
    };
  };

  const getEffectiveSetting = (path, opts = {}) => {
    const normalized = normalizePath(path);
    if(!normalized.length || EXCLUDED_SETTING_ROOTS.has(normalized[0])) {
      return {found: false, value: undefined, rev: 0, updatedAt: 0};
    }
    const entries = getSortedSettingsEntriesFromEnvelope(readEnvelope(opts.storage));
    let found = false;
    let effectiveValue;
    let effectiveRev = 0;
    let effectiveUpdatedAt = 0;

    for(const entry of entries) {
      if(entry.path.length === normalized.length && entry.path.every((seg, idx) => seg === normalized[idx])) {
        const cloned = cloneJsonValue(entry.value);
        found = true;
        effectiveValue = cloned.ok ? cloned.value : entry.value;
        effectiveRev = entry.rev;
        effectiveUpdatedAt = entry.updatedAt;
      } else if(isStrictPrefix(entry.path, normalized)) {
        const tail = normalized.slice(entry.path.length);
        const nested = getValueAtPath(entry.value, tail);
        if(nested.found) {
          const cloned = cloneJsonValue(nested.value);
          found = true;
          effectiveValue = cloned.ok ? cloned.value : nested.value;
          effectiveRev = entry.rev;
          effectiveUpdatedAt = entry.updatedAt;
        }
      } else if(isStrictPrefix(normalized, entry.path) && found && isPlainObject(effectiveValue)) {
        const tail = entry.path.slice(normalized.length);
        const cloned = cloneJsonValue(entry.value);
        setDeepProperty(effectiveValue, joinDeepPath(...tail), cloned.ok ? cloned.value : entry.value);
        effectiveRev = Math.max(effectiveRev, entry.rev);
        effectiveUpdatedAt = Math.max(effectiveUpdatedAt, entry.updatedAt);
      }
    }

    return {found, value: effectiveValue, rev: effectiveRev, updatedAt: effectiveUpdatedAt};
  };

  const setSetting = (path, value, opts = {}) => {
    const normalized = normalizePath(path);
    if(!normalized.length || EXCLUDED_SETTING_ROOTS.has(normalized[0])) {
      return null;
    }
    const cloned = cloneJsonValue(value, MAX_SETTING_VALUE_BYTES);
    if(!cloned.ok) {
      return null;
    }

    const envelope = readEnvelope(opts.storage);
    const {rev, updatedAt} = nextStamp(envelope);
    const pathKey = joinDeepPath(...normalized);

    // Setting a parent object supersedes older descendant overrides under that parent.
    for(const [existingKey, existingRecord] of Object.entries(envelope.settings)) {
      const existingPath = normalizePath(existingRecord?.path || existingKey);
      if(isStrictPrefix(normalized, existingPath)) {
        delete envelope.settings[existingKey];
      }
    }

    envelope.settings[pathKey] = {
      path: normalized,
      value: cloned.value,
      rev,
      updatedAt
    };

    writeEnvelope(envelope, opts.storage);
    if(!opts.silent) {
      notifySettings('local', opts.storage);
    }
    return envelope.settings[pathKey];
  };

  const removeSetting = (path, opts = {}) => {
    const normalized = normalizePath(path);
    if(!normalized.length) {
      return false;
    }
    const envelope = readEnvelope(opts.storage);
    const pathKey = joinDeepPath(...normalized);
    if(!Object.prototype.hasOwnProperty.call(envelope.settings, pathKey)) {
      return false;
    }
    delete envelope.settings[pathKey];
    nextStamp(envelope);
    writeEnvelope(envelope, opts.storage);
    if(!opts.silent) {
      notifySettings('local', opts.storage);
    }
    return true;
  };

  const applySettingsToObject = (target, opts = {}) => {
    if(!isPlainObject(target)) {
      return {changedPaths: [], appliedCount: 0};
    }
    const entries = getSortedSettingsEntriesFromEnvelope(readEnvelope(opts.storage));
    const changedPaths = [];
    for(const entry of entries) {
      const current = getDeepProperty(target, entry.path);
      const cloned = cloneJsonValue(entry.value);
      const nextValue = cloned.ok ? cloned.value : entry.value;
      if(!arePreferenceValuesEqual(current, nextValue)) {
        changedPaths.push(entry.path);
      }
      setDeepProperty(target, joinDeepPath(...entry.path), nextValue);
    }
    return {changedPaths, appliedCount: changedPaths.length};
  };

  const overlayDescendantSettings = (parentPath, incomingValue, opts = {}) => {
    const normalized = normalizePath(parentPath);
    if(!normalized.length || !isPlainObject(incomingValue)) {
      return incomingValue;
    }
    const entries = getSortedSettingsEntriesFromEnvelope(readEnvelope(opts.storage));
    const descendants = entries.filter((entry) => isStrictPrefix(normalized, entry.path));
    if(!descendants.length) {
      return incomingValue;
    }
    const clonedParent = cloneJsonValue(incomingValue);
    const merged = clonedParent.ok ? clonedParent.value : {...incomingValue};
    for(const entry of descendants) {
      const tail = entry.path.slice(normalized.length);
      const clonedValue = cloneJsonValue(entry.value);
      setDeepProperty(merged, joinDeepPath(...tail), clonedValue.ok ? clonedValue.value : entry.value);
    }
    return merged;
  };

  const seedSettingsFromObject = (source, defaults = {}, paths = MIGRATABLE_UI_SETTING_PATHS, opts = {}) => {
    if(!isPlainObject(source)) {
      return 0;
    }
    let seeded = 0;
    for(const path of paths) {
      const normalized = normalizePath(path);
      if(!normalized.length || EXCLUDED_SETTING_ROOTS.has(normalized[0])) {
        continue;
      }
      if(getEffectiveSetting(normalized, opts).found) {
        continue;
      }
      const sourceLookup = getValueAtPath(source, normalized);
      if(!sourceLookup.found || sourceLookup.value === undefined) {
        continue;
      }
      const defaultLookup = getValueAtPath(defaults, normalized);
      if(!defaultLookup.found || !arePreferenceValuesEqual(sourceLookup.value, defaultLookup.value)) {
        if(setSetting(normalized, sourceLookup.value, {...opts, silent: true})) {
          seeded += 1;
        }
      }
    }
    return seeded;
  };

  const getNamespace = (name, opts = {}) => {
    const {
      legacyKey,
      parseLegacy = safeParseJson,
      mirrorLegacyKey = false,
      fallback = null,
      storage: overrideStorage
    } = opts;
    const storage = resolveStorage(overrideStorage);
    const envelope = readEnvelope(overrideStorage);
    const record = envelope.namespaces[name];

    if(isPlainObject(record)) {
      if(mirrorLegacyKey && legacyKey && storage && typeof storage.getItem === 'function') {
        try {
          if(record.mirroredLegacyKey === legacyKey && storage.getItem(legacyKey) === null) {
            delete envelope.namespaces[name];
            nextStamp(envelope);
            writeEnvelope(envelope, overrideStorage);
            return fallback;
          }
        } catch(_err) {}
      }
      const cloned = cloneJsonValue(record.value);
      return cloned.ok ? cloned.value : fallback;
    }

    if(legacyKey && storage && typeof storage.getItem === 'function') {
      try {
        const raw = storage.getItem(legacyKey);
        if(raw !== null && raw !== undefined) {
          const parsed = parseLegacy(raw);
          if(parsed !== undefined && parsed !== null) {
            const cloned = cloneJsonValue(parsed);
            if(cloned.ok) {
              const {rev, updatedAt} = nextStamp(envelope);
              envelope.namespaces[name] = {
                value: cloned.value,
                rev,
                updatedAt,
                ...(mirrorLegacyKey ? {mirroredLegacyKey: legacyKey} : {})
              };
              writeEnvelope(envelope, overrideStorage);
              return cloneJsonValue(cloned.value).value;
            }
          }
        }
      } catch(_err) {}
    }

    return fallback;
  };

  const setNamespace = (name, value, opts = {}) => {
    const {
      legacyKey,
      serializeLegacy = (val) => JSON.stringify(val),
      mirrorLegacyKey = false,
      storage: overrideStorage,
      silent = false
    } = opts;
    const cloned = cloneJsonValue(value);
    if(!cloned.ok) {
      return null;
    }

    const storage = resolveStorage(overrideStorage);
    const envelope = readEnvelope(overrideStorage);
    const {rev, updatedAt} = nextStamp(envelope);
    envelope.namespaces[name] = {
      value: cloned.value,
      rev,
      updatedAt,
      ...(mirrorLegacyKey && legacyKey ? {mirroredLegacyKey: legacyKey} : {})
    };
    writeEnvelope(envelope, overrideStorage);

    if(mirrorLegacyKey && legacyKey && storage && typeof storage.setItem === 'function') {
      try {
        storage.setItem(legacyKey, serializeLegacy(cloned.value));
      } catch(_err) {}
    }

    if(!silent) {
      notifyNamespace(name, cloneJsonValue(cloned.value).value, 'local');
    }
    return envelope.namespaces[name];
  };

  const patchNamespace = (name, patchOrUpdater, opts = {}) => {
    const current = getNamespace(name, {...opts, fallback: {}});
    const base = isPlainObject(current) ? current : {};
    const next = typeof patchOrUpdater === 'function' ?
      patchOrUpdater(base) :
      {...base, ...patchOrUpdater};
    return setNamespace(name, next, opts);
  };

  const removeNamespace = (name, opts = {}) => {
    const {legacyKey, storage: overrideStorage, silent = false} = opts;
    const storage = resolveStorage(overrideStorage);
    const envelope = readEnvelope(overrideStorage);
    const existed = Object.prototype.hasOwnProperty.call(envelope.namespaces, name);
    if(existed) {
      delete envelope.namespaces[name];
      nextStamp(envelope);
      writeEnvelope(envelope, overrideStorage);
    }
    if(legacyKey && storage && typeof storage.removeItem === 'function') {
      try {
        storage.removeItem(legacyKey);
      } catch(_err) {}
    }
    if(existed && !silent) {
      notifyNamespace(name, undefined, 'local');
    }
    return existed;
  };

  const subscribeSettings = (listener) => {
    ensureStorageListener();
    settingsListeners.add(listener);
    let active = true;
    return () => {
      if(!active) {
        return;
      }
      active = false;
      settingsListeners.delete(listener);
      maybeReleaseStorageListener();
    };
  };

  const subscribeNamespace = (name, listener) => {
    ensureStorageListener();
    let listeners = namespaceListeners.get(name);
    if(!listeners) {
      listeners = new Set();
      namespaceListeners.set(name, listeners);
    }
    listeners.add(listener);
    let active = true;
    return () => {
      if(!active) {
        return;
      }
      active = false;
      listeners.delete(listener);
      if(!listeners.size) {
        namespaceListeners.delete(name);
      }
      maybeReleaseStorageListener();
    };
  };

  const clear = (opts = {}) => {
    memoryEnvelope = createEmptyEnvelope();
    lastRevision = 0;
    lastUpdatedAt = 0;
    const storage = resolveStorage(opts.storage);
    if(storage && typeof storage.removeItem === 'function') {
      try {
        storage.removeItem(storageKey);
      } catch(_err) {}
    }
  };

  const dispose = () => {
    settingsListeners.clear();
    namespaceListeners.clear();
    maybeReleaseStorageListener();
  };

  return {
    storageKey,
    getSetting,
    getEffectiveSetting,
    getSavedSettingsEntries,
    setSetting,
    removeSetting,
    applySettingsToObject,
    overlayDescendantSettings,
    seedSettingsFromObject,
    getNamespace,
    setNamespace,
    patchNamespace,
    removeNamespace,
    subscribeSettings,
    subscribeNamespace,
    clear,
    dispose
  };
}

export const userPreferences = createUserPreferencesStore();
export default userPreferences;
