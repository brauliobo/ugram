const fs = require('node:fs');
const path = require('node:path');
const {
  DEFAULT_ACCOUNT_ID,
  DEFAULT_ACCOUNT_LABEL,
  EXTERNAL_SERVICE_CONFIG,
  MAX_ACCOUNT_LABEL_LENGTH
} = require('../multimodalConstants');

function validateAccountLabel(label) {
  if(typeof label !== 'string' || !label.trim()) {
    throw new Error('Account label must be a non-empty string');
  }
  const trimmed = label.trim();
  if(trimmed.length > MAX_ACCOUNT_LABEL_LENGTH) {
    throw new Error(`Account label must be at most ${MAX_ACCOUNT_LABEL_LENGTH} characters`);
  }
  return trimmed;
}

function sanitizeAccountLabel(label, fallback = DEFAULT_ACCOUNT_LABEL) {
  if(typeof label !== 'string') {
    return fallback;
  }
  const trimmed = label.trim();
  if(!trimmed) {
    return fallback;
  }
  return trimmed.slice(0, MAX_ACCOUNT_LABEL_LENGTH);
}

function createDefaultAccountStore() {
  const accounts = {};
  const activeAccounts = {};
  for(const mode of Object.keys(EXTERNAL_SERVICE_CONFIG)) {
    accounts[mode] = [{id: DEFAULT_ACCOUNT_ID, label: DEFAULT_ACCOUNT_LABEL}];
    activeAccounts[mode] = DEFAULT_ACCOUNT_ID;
  }
  return {accounts, activeAccounts};
}

function loadAccountsStore(storePath) {
  const store = createDefaultAccountStore();
  if(typeof storePath !== 'string' || !storePath.trim()) {
    return store;
  }

  try {
    if(!fs.existsSync(storePath)) {
      return store;
    }
    const raw = fs.readFileSync(storePath, 'utf8');
    const parsed = JSON.parse(raw);
    if(!parsed || typeof parsed !== 'object') {
      return store;
    }

    for(const mode of Object.keys(EXTERNAL_SERVICE_CONFIG)) {
      const rawList = Array.isArray(parsed.accounts?.[mode]) ? parsed.accounts[mode] : [];
      const seen = new Set();
      const sanitized = [];

      for(const entry of rawList) {
        const id = typeof entry?.id === 'string' ? entry.id.trim() : '';
        if(!id || seen.has(id)) {
          continue;
        }
        seen.add(id);
        sanitized.push({
          id,
          label: sanitizeAccountLabel(entry?.label, id === DEFAULT_ACCOUNT_ID ? DEFAULT_ACCOUNT_LABEL : `Account ${sanitized.length + 1}`)
        });
      }

      if(!seen.has(DEFAULT_ACCOUNT_ID)) {
        sanitized.unshift({id: DEFAULT_ACCOUNT_ID, label: DEFAULT_ACCOUNT_LABEL});
      }

      store.accounts[mode] = sanitized;
      const savedActive = typeof parsed.activeAccounts?.[mode] === 'string' ? parsed.activeAccounts[mode].trim() : '';
      store.activeAccounts[mode] = sanitized.some((acc) => acc.id === savedActive) ? savedActive : DEFAULT_ACCOUNT_ID;
    }
  } catch(error) {
    console.warn(`Failed to load multimodal accounts store (${storePath}):`, error?.message || error);
  }

  return store;
}

function saveAccountsStoreToDisk(storePath, accountStore) {
  if(typeof storePath !== 'string' || !storePath.trim()) {
    return;
  }

  try {
    fs.mkdirSync(path.dirname(storePath), {recursive: true});
    const payload = JSON.stringify({
      accounts:       accountStore.accounts,
      activeAccounts: accountStore.activeAccounts
    }, null, 2);
    const tmpPath = `${storePath}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmpPath, payload, {encoding: 'utf8', mode: 0o600});
    fs.renameSync(tmpPath, storePath);
  } catch(error) {
    console.warn(`Failed to save multimodal accounts store (${storePath}):`, error?.message || error);
  }
}

module.exports = {
  createDefaultAccountStore,
  loadAccountsStore,
  sanitizeAccountLabel,
  saveAccountsStoreToDisk,
  validateAccountLabel
};
