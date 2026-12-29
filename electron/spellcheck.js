const fs = require('node:fs');
const path = require('node:path');

const SPELLCHECK_PREFS_FILENAME = 'ugram-spellcheck-prefs.json';

const DEFAULT_SPELLCHECK_PREFS = Object.freeze({
  enabled:   true,
  languages: Object.freeze([])
});

const SPELLCHECK_CHANNELS = Object.freeze({
  getState:              'ugram-spellcheck-get-state',
  getAvailableLanguages: 'ugram-spellcheck-get-available-languages',
  getLanguages:          'ugram-spellcheck-get-languages',
  setLanguages:          'ugram-spellcheck-set-languages',
  setEnabled:            'ugram-spellcheck-set-enabled',
  addWord:               'ugram-spellcheck-add-word'
});

function normalizeLanguages(languages, availableLanguages = null) {
  if(!Array.isArray(languages)) {
    return [];
  }

  let availableMap = null;
  if(Array.isArray(availableLanguages) && availableLanguages.length > 0) {
    availableMap = new Map();
    for(const code of availableLanguages) {
      if(typeof code !== 'string') {
        continue;
      }
      const trimmed = code.trim();
      if(trimmed) {
        availableMap.set(trimmed.toLowerCase(), trimmed);
      }
    }
  }

  const seen = new Set();
  const normalized = [];
  for(const entry of languages) {
    if(typeof entry !== 'string') {
      continue;
    }
    const trimmed = entry.trim();
    if(!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    const resolved = availableMap ? availableMap.get(key) : trimmed;
    if(!resolved) {
      continue;
    }
    const canonicalKey = resolved.toLowerCase();
    if(seen.has(canonicalKey)) {
      continue;
    }
    seen.add(canonicalKey);
    normalized.push(resolved);
  }

  return normalized;
}

function loadSpellcheckPrefs(prefsPath) {
  const defaults = {
    enabled:   DEFAULT_SPELLCHECK_PREFS.enabled,
    languages: []
  };

  if(typeof prefsPath !== 'string' || !prefsPath.trim()) {
    return defaults;
  }

  try {
    if(!fs.existsSync(prefsPath)) {
      return defaults;
    }

    const raw = fs.readFileSync(prefsPath, 'utf8');
    const parsed = JSON.parse(raw);
    if(!parsed || typeof parsed !== 'object') {
      return defaults;
    }

    return {
      enabled:   typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_SPELLCHECK_PREFS.enabled,
      languages: normalizeLanguages(parsed.languages)
    };
  } catch(error) {
    console.warn(`Failed to load spellcheck preferences (${prefsPath}):`, error?.message || error);
    return defaults;
  }
}

function saveSpellcheckPrefs(prefsPath, prefs) {
  if(typeof prefsPath !== 'string' || !prefsPath.trim()) {
    return false;
  }

  const tmpPath = `${prefsPath}.tmp.${process.pid}.${Date.now()}`;
  try {
    fs.mkdirSync(path.dirname(prefsPath), {recursive: true});
    const payload = `${JSON.stringify({
      enabled:   Boolean(prefs?.enabled),
      languages: normalizeLanguages(prefs?.languages)
    }, null, 2)}\n`;
    fs.writeFileSync(tmpPath, payload, {encoding: 'utf8', mode: 0o600});
    fs.renameSync(tmpPath, prefsPath);
    return true;
  } catch(error) {
    console.warn(`Failed to save spellcheck preferences (${prefsPath}):`, error?.message || error);
    try {
      if(fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch(cleanupError) {}
    return false;
  }
}

function buildSpellcheckContextMenuItems(webContents, params) {
  const misspelledWord = typeof params?.misspelledWord === 'string'
    ? params.misspelledWord.trim()
    : '';
  if(!misspelledWord) {
    return [];
  }

  const items = [];
  const suggestions = Array.isArray(params?.dictionarySuggestions)
    ? params.dictionarySuggestions.filter((item) => typeof item === 'string' && item.trim().length > 0)
    : [];

  for(const suggestion of suggestions) {
    items.push({
      label: suggestion,
      click: () => webContents?.replaceMisspelling?.(suggestion)
    });
  }

  items.push({
    label: `Add "${misspelledWord}" to Dictionary`,
    click: () => webContents?.session?.addWordToSpellCheckerDictionary?.(misspelledWord)
  });

  items.push({type: 'separator'});
  return items;
}

function resolveDefaultSession(sessionArg) {
  if(!sessionArg || typeof sessionArg !== 'object') {
    return null;
  }
  if(sessionArg.defaultSession && typeof sessionArg.defaultSession === 'object') {
    return sessionArg.defaultSession;
  }
  if(
    typeof sessionArg.setSpellCheckerEnabled === 'function' ||
    typeof sessionArg.setSpellCheckerLanguages === 'function' ||
    Array.isArray(sessionArg.availableSpellCheckerLanguages)
  ) {
    return sessionArg;
  }
  return null;
}

function createSpellcheckManager({
  session,
  ipcMain = null,
  prefsPath = null,
  userDataDir = null,
  app = null
} = {}) {
  const resolvedPrefsPath = (typeof prefsPath === 'string' && prefsPath.trim())
    ? prefsPath.trim()
    : (typeof userDataDir === 'string' && userDataDir.trim())
      ? path.join(userDataDir.trim(), SPELLCHECK_PREFS_FILENAME)
      : (typeof app?.getPath === 'function')
        ? path.join(app.getPath('userData'), SPELLCHECK_PREFS_FILENAME)
        : null;

  const defaultSession = resolveDefaultSession(session);
  const managedSessions = new Set();
  if(defaultSession) {
    managedSessions.add(defaultSession);
  }

  function getAvailableLanguages() {
    const raw = defaultSession?.availableSpellCheckerLanguages;
    return normalizeLanguages(raw);
  }

  const persisted = loadSpellcheckPrefs(resolvedPrefsPath);
  const initialAvailable = getAvailableLanguages();
  let enabled = persisted.enabled;
  let languages = persisted.languages.length > 0
    ? normalizeLanguages(persisted.languages, initialAvailable)
    : (typeof defaultSession?.getSpellCheckerLanguages === 'function'
      ? normalizeLanguages(defaultSession.getSpellCheckerLanguages(), initialAvailable)
      : []);
  let hasExplicitLanguages = persisted.languages.length > 0;
  let destroyed = false;

  function applyToSession(targetSession, forceLanguages = false) {
    if(!targetSession || typeof targetSession !== 'object') {
      return;
    }

    if(typeof targetSession.setSpellCheckerEnabled === 'function') {
      try {
        targetSession.setSpellCheckerEnabled(enabled);
      } catch(error) {
        console.warn('Failed to apply spellchecker enabled state:', error?.message || error);
      }
    }

    if((forceLanguages || hasExplicitLanguages || languages.length > 0) && typeof targetSession.setSpellCheckerLanguages === 'function') {
      try {
        targetSession.setSpellCheckerLanguages([...languages]);
      } catch(error) {
        console.warn('Failed to apply spellchecker languages:', error?.message || error);
      }
    }
  }

  for(const ses of managedSessions) {
    applyToSession(ses, false);
  }

  function getLanguages() {
    return [...languages];
  }

  function isEnabled() {
    return enabled;
  }

  function getState() {
    return {
      enabled,
      languages:          [...languages],
      availableLanguages: getAvailableLanguages()
    };
  }

  function setEnabled(nextEnabled) {
    enabled = Boolean(nextEnabled);
    for(const ses of managedSessions) {
      if(typeof ses.setSpellCheckerEnabled === 'function') {
        try {
          ses.setSpellCheckerEnabled(enabled);
        } catch(error) {
          console.warn('Failed to update spellchecker enabled state:', error?.message || error);
        }
      }
    }
    saveSpellcheckPrefs(resolvedPrefsPath, {enabled, languages});
    return getState();
  }

  function setLanguages(nextLanguages) {
    const available = getAvailableLanguages();
    languages = normalizeLanguages(nextLanguages, available);
    hasExplicitLanguages = true;
    for(const ses of managedSessions) {
      if(typeof ses.setSpellCheckerLanguages === 'function') {
        try {
          ses.setSpellCheckerLanguages([...languages]);
        } catch(error) {
          console.warn('Failed to update spellchecker languages:', error?.message || error);
        }
      }
    }
    saveSpellcheckPrefs(resolvedPrefsPath, {enabled, languages});
    return getState();
  }

  function addWordToSpellCheckerDictionary(word) {
    const trimmed = typeof word === 'string' ? word.trim() : '';
    if(!trimmed) {
      return false;
    }

    let added = false;
    for(const ses of managedSessions) {
      if(typeof ses.addWordToSpellCheckerDictionary === 'function') {
        try {
          const result = ses.addWordToSpellCheckerDictionary(trimmed);
          if(result !== false) {
            added = true;
          }
        } catch(error) {
          console.warn('Failed to add word to spellchecker dictionary:', error?.message || error);
        }
      }
    }
    return added;
  }

  function attachSession(targetSession) {
    if(!targetSession || typeof targetSession !== 'object') {
      return false;
    }
    managedSessions.add(targetSession);
    applyToSession(targetSession, hasExplicitLanguages);
    return true;
  }

  const registeredChannels = [];
  if(ipcMain && typeof ipcMain.handle === 'function') {
    const handlers = [
      [SPELLCHECK_CHANNELS.getState, () => getState()],
      [SPELLCHECK_CHANNELS.getAvailableLanguages, () => getAvailableLanguages()],
      [SPELLCHECK_CHANNELS.getLanguages, () => getLanguages()],
      [SPELLCHECK_CHANNELS.setLanguages, (_event, nextLanguages) => setLanguages(nextLanguages)],
      [SPELLCHECK_CHANNELS.setEnabled, (_event, nextEnabled) => setEnabled(nextEnabled)],
      [SPELLCHECK_CHANNELS.addWord, (_event, word) => addWordToSpellCheckerDictionary(word)]
    ];
    for(const [channel, handler] of handlers) {
      ipcMain.handle(channel, handler);
      registeredChannels.push(channel);
    }
  }

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;
    if(ipcMain && typeof ipcMain.removeHandler === 'function') {
      for(const channel of registeredChannels) {
        ipcMain.removeHandler(channel);
      }
    }
    registeredChannels.length = 0;
    managedSessions.clear();
  }

  return {
    addWord: addWordToSpellCheckerDictionary,
    addWordToSpellCheckerDictionary,
    attachSession,
    destroy,
    getAvailableLanguages,
    getLanguages,
    getState,
    isEnabled,
    prefsPath: resolvedPrefsPath,
    setEnabled,
    setLanguages
  };
}

module.exports = {
  buildSpellcheckContextMenuItems,
  createSpellcheckManager,
  DEFAULT_SPELLCHECK_PREFS,
  loadSpellcheckPrefs,
  normalizeLanguages,
  saveSpellcheckPrefs,
  SPELLCHECK_CHANNELS,
  SPELLCHECK_PREFS_FILENAME
};
