const {randomUUID} = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const PROXY_PREFS_FILENAME = 'ugram-proxy-prefs.json';
const VALID_PROXY_TYPES = Object.freeze(['socks5', 'http']);
const DEFAULT_TEST_TIMEOUT_MS = 5000;

const DEFAULT_PROXY_PREFS = Object.freeze({
  enabled:  false,
  activeId: null,
  proxies:  Object.freeze([])
});

const PROXY_CHANNELS = Object.freeze({
  getState:    'ugram-proxy-get-state',
  setEnabled:  'ugram-proxy-set-enabled',
  setActive:   'ugram-proxy-set-active',
  saveProxy:   'ugram-proxy-save-proxy',
  deleteProxy: 'ugram-proxy-delete-proxy',
  testProxy:   'ugram-proxy-test-proxy'
});

const INVALID_HOST_CHARS_RE = /[\s;,"'@/?#\\]/;

function normalizeHost(rawHost) {
  if(typeof rawHost !== 'string') {
    return null;
  }
  const trimmed = rawHost.trim();
  if(!trimmed || INVALID_HOST_CHARS_RE.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function normalizePort(rawPort) {
  const num = typeof rawPort === 'number' ? rawPort : Number.parseInt(String(rawPort ?? '').trim(), 10);
  if(!Number.isInteger(num) || num < 1 || num > 65535) {
    return null;
  }
  return num;
}

function normalizeProxyType(rawType) {
  if(typeof rawType !== 'string') {
    return null;
  }
  const normalized = rawType.trim().toLowerCase();
  return VALID_PROXY_TYPES.includes(normalized) ? normalized : null;
}

function normalizeProxyProfile(input, {generateId = false} = {}) {
  if(!input || typeof input !== 'object') {
    return null;
  }

  const type = normalizeProxyType(input.type);
  const host = normalizeHost(input.host);
  const port = normalizePort(input.port);
  if(!type || !host || !port) {
    return null;
  }

  const rawId = typeof input.id === 'string' ? input.id.trim() : '';
  const id = rawId || (generateId ? randomUUID() : '');
  if(!id) {
    return null;
  }

  const username = typeof input.username === 'string' ? input.username.trim() : '';
  const password = typeof input.password === 'string' ? input.password : '';

  return {
    id,
    type,
    host,
    port,
    username,
    password
  };
}

function cloneProxy(proxy) {
  return proxy ? {...proxy} : null;
}

function buildProxyRules(proxy) {
  const normalized = normalizeProxyProfile(proxy, {generateId: true});
  if(!normalized) {
    throw new Error('Invalid proxy configuration');
  }
  const host = normalized.host.includes(':') && !normalized.host.startsWith('[') ?
    `[${normalized.host}]` :
    normalized.host;
  return `${normalized.type}://${host}:${normalized.port}`;
}

function loadProxyPrefs(prefsPath) {
  const defaults = {
    enabled:  DEFAULT_PROXY_PREFS.enabled,
    activeId: DEFAULT_PROXY_PREFS.activeId,
    proxies:  []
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

    const seen = new Set();
    const proxies = [];
    if(Array.isArray(parsed.proxies)) {
      for(const entry of parsed.proxies) {
        const normalized = normalizeProxyProfile(entry);
        if(!normalized || seen.has(normalized.id)) {
          continue;
        }
        seen.add(normalized.id);
        proxies.push(normalized);
      }
    }

    const candidateActiveId = typeof parsed.activeId === 'string' ? parsed.activeId.trim() : '';
    const activeId = candidateActiveId && seen.has(candidateActiveId) ? candidateActiveId : null;
    const enabled = Boolean(parsed.enabled) && Boolean(activeId);

    return {
      enabled,
      activeId,
      proxies
    };
  } catch(error) {
    console.warn(`Failed to load proxy preferences (${prefsPath}):`, error?.message || error);
    return defaults;
  }
}

function saveProxyPrefs(prefsPath, prefs) {
  if(typeof prefsPath !== 'string' || !prefsPath.trim()) {
    return false;
  }

  const tmpPath = `${prefsPath}.tmp.${process.pid}.${Date.now()}`;
  try {
    fs.mkdirSync(path.dirname(prefsPath), {recursive: true});
    const proxies = Array.isArray(prefs?.proxies) ?
      prefs.proxies.map((entry) => normalizeProxyProfile(entry)).filter(Boolean) :
      [];
    const activeId = typeof prefs?.activeId === 'string' && proxies.some((p) => p.id === prefs.activeId) ?
      prefs.activeId :
      null;
    const payload = `${JSON.stringify({
      enabled: Boolean(prefs?.enabled) && Boolean(activeId),
      activeId,
      proxies
    }, null, 2)}\n`;
    fs.writeFileSync(tmpPath, payload, {encoding: 'utf8', mode: 0o600});
    try {
      fs.chmodSync(tmpPath, 0o600);
    } catch(chmodError) {}
    fs.renameSync(tmpPath, prefsPath);
    return true;
  } catch(error) {
    console.warn(`Failed to save proxy preferences (${prefsPath}):`, error?.message || error);
    try {
      if(fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch(cleanupError) {}
    return false;
  }
}

function testProxyReachability(target, {timeoutMs = DEFAULT_TEST_TIMEOUT_MS, connectImpl = net.connect} = {}) {
  const host = normalizeHost(target?.host);
  const port = normalizePort(target?.port);
  if(!host || !port) {
    return Promise.resolve({
      ok:        false,
      latencyMs: null,
      error:     'Invalid proxy host or port'
    });
  }

  const effectiveHost = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  const safeTimeout = Math.max(100, Number(timeoutMs) || DEFAULT_TEST_TIMEOUT_MS);

  return new Promise((resolve) => {
    const startNs = process.hrtime.bigint();
    let settled = false;
    let timer = null;
    let socket = null;

    const finish = (result) => {
      if(settled) return;
      settled = true;
      if(timer) {
        clearTimeout(timer);
        timer = null;
      }
      if(socket) {
        try {
          socket.removeAllListeners?.();
          socket.destroy?.();
        } catch(error) {}
        socket = null;
      }
      resolve(result);
    };

    try {
      socket = connectImpl({host: effectiveHost, port});
    } catch(error) {
      finish({
        ok:        false,
        latencyMs: null,
        error:     error?.message || 'Failed to initiate TCP connection'
      });
      return;
    }

    timer = setTimeout(() => {
      finish({
        ok:        false,
        latencyMs: null,
        error:     'Connection timed out'
      });
    }, safeTimeout);

    if(typeof socket.setTimeout === 'function') {
      socket.setTimeout(safeTimeout);
    }

    socket.once('connect', () => {
      const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      finish({
        ok:        true,
        latencyMs: Math.max(0, Math.round(elapsedMs)),
        error:     null
      });
    });

    socket.once('timeout', () => {
      finish({
        ok:        false,
        latencyMs: null,
        error:     'Connection timed out'
      });
    });

    socket.once('error', (error) => {
      finish({
        ok:        false,
        latencyMs: null,
        error:     error?.message || 'Connection failed'
      });
    });
  });
}

function resolveDefaultSession(sessionArg) {
  if(!sessionArg || typeof sessionArg !== 'object') {
    return null;
  }
  if(sessionArg.defaultSession && typeof sessionArg.defaultSession.setProxy === 'function') {
    return sessionArg.defaultSession;
  }
  if(typeof sessionArg.setProxy === 'function') {
    return sessionArg;
  }
  return null;
}

function createProxyManager({
  session = null,
  ipcMain = null,
  prefsPath = null,
  userDataDir = null,
  app = null,
  connectImpl = net.connect
} = {}) {
  const resolvedPrefsPath = (typeof prefsPath === 'string' && prefsPath.trim()) ?
    prefsPath.trim() :
    (typeof userDataDir === 'string' && userDataDir.trim()) ?
      path.join(userDataDir.trim(), PROXY_PREFS_FILENAME) :
      (typeof app?.getPath === 'function') ?
        path.join(app.getPath('userData'), PROXY_PREFS_FILENAME) :
        null;

  const defaultSession = resolveDefaultSession(session);
  const managedSessions = new Set();
  if(defaultSession) {
    managedSessions.add(defaultSession);
  }

  const persisted = loadProxyPrefs(resolvedPrefsPath);
  let enabled = persisted.enabled;
  let activeId = persisted.activeId;
  let proxies = persisted.proxies.map(cloneProxy);
  let destroyed = false;

  function findProxy(id) {
    if(typeof id !== 'string' || !id) return null;
    return proxies.find((proxy) => proxy.id === id) || null;
  }

  function getActiveProxy() {
    return findProxy(activeId);
  }

  function getState() {
    const activeProxy = getActiveProxy();
    return {
      enabled:     Boolean(enabled && activeProxy),
      activeId:    activeProxy ? activeProxy.id : null,
      proxies:     proxies.map(cloneProxy),
      activeProxy: cloneProxy(activeProxy)
    };
  }

  function persist() {
    saveProxyPrefs(resolvedPrefsPath, {enabled, activeId, proxies});
  }

  async function applyToSession(targetSession) {
    if(!targetSession || typeof targetSession.setProxy !== 'function') {
      return false;
    }
    const activeProxy = getActiveProxy();
    const config = enabled && activeProxy ?
      {proxyRules: buildProxyRules(activeProxy)} :
      {mode: 'direct'};
    try {
      await targetSession.setProxy(config);
      return true;
    } catch(error) {
      console.warn('Failed to apply proxy configuration to session:', error?.message || error);
      return false;
    }
  }

  async function applyProxy() {
    if(destroyed) {
      return false;
    }
    const results = await Promise.all([...managedSessions].map((ses) => applyToSession(ses)));
    return results.every(Boolean);
  }

  async function setEnabled(nextEnabled) {
    const wantEnabled = Boolean(nextEnabled);
    if(wantEnabled && !getActiveProxy() && proxies.length > 0) {
      activeId = proxies[0].id;
    }
    enabled = wantEnabled && Boolean(getActiveProxy());
    persist();
    await applyProxy();
    return getState();
  }

  async function setActive(proxyId) {
    if(proxyId === null || proxyId === undefined || proxyId === '') {
      activeId = null;
      enabled = false;
      persist();
      await applyProxy();
      return getState();
    }

    const found = findProxy(String(proxyId));
    if(!found) {
      throw new Error(`Proxy not found: ${proxyId}`);
    }

    activeId = found.id;
    persist();
    await applyProxy();
    return getState();
  }

  async function saveProxy(proxyInput) {
    const normalized = normalizeProxyProfile(proxyInput, {generateId: true});
    if(!normalized) {
      throw new Error('Invalid proxy profile: require type (socks5 or http), host, and port (1-65535)');
    }

    const existingIndex = proxies.findIndex((proxy) => proxy.id === normalized.id);
    if(existingIndex >= 0) {
      proxies[existingIndex] = normalized;
    } else {
      proxies.push(normalized);
    }

    if(!activeId) {
      activeId = normalized.id;
    }

    persist();
    if(enabled && activeId === normalized.id) {
      await applyProxy();
    }
    return getState();
  }

  async function deleteProxy(proxyId) {
    const targetId = String(proxyId ?? '');
    const nextProxies = proxies.filter((proxy) => proxy.id !== targetId);
    if(nextProxies.length === proxies.length) {
      return getState();
    }

    proxies = nextProxies;
    if(activeId === targetId) {
      activeId = proxies[0]?.id || null;
      if(!activeId) {
        enabled = false;
      }
    }

    persist();
    await applyProxy();
    return getState();
  }

  async function testProxy(target, options = {}) {
    const resolvedTarget = typeof target === 'string' ? findProxy(target) : target;
    if(!resolvedTarget) {
      return {
        ok:        false,
        latencyMs: null,
        error:     'Proxy not found'
      };
    }
    return testProxyReachability(resolvedTarget, {
      timeoutMs:   options?.timeoutMs ?? DEFAULT_TEST_TIMEOUT_MS,
      connectImpl: options?.connectImpl || connectImpl
    });
  }

  async function attachSession(targetSession) {
    if(!targetSession || typeof targetSession.setProxy !== 'function') {
      return false;
    }
    managedSessions.add(targetSession);
    return applyToSession(targetSession);
  }

  function handleAppLogin(event, _webContents, _details, authInfo, callback) {
    if(!authInfo?.isProxy || !enabled) {
      return;
    }
    const activeProxy = getActiveProxy();
    if(!activeProxy || !activeProxy.username) {
      return;
    }
    if(authInfo.host && authInfo.host !== activeProxy.host) {
      return;
    }
    event?.preventDefault?.();
    callback?.(activeProxy.username, activeProxy.password || '');
  }

  if(app && typeof app.on === 'function') {
    app.on('login', handleAppLogin);
  }

  const registeredChannels = [];
  if(ipcMain && typeof ipcMain.handle === 'function') {
    const handlers = [
      [PROXY_CHANNELS.getState, () => getState()],
      [PROXY_CHANNELS.setEnabled, (_event, nextEnabled) => setEnabled(nextEnabled)],
      [PROXY_CHANNELS.setActive, (_event, proxyId) => setActive(proxyId)],
      [PROXY_CHANNELS.saveProxy, (_event, proxyInput) => saveProxy(proxyInput)],
      [PROXY_CHANNELS.deleteProxy, (_event, proxyId) => deleteProxy(proxyId)],
      [PROXY_CHANNELS.testProxy, (_event, target, options) => testProxy(target, options)]
    ];
    for(const [channel, handler] of handlers) {
      ipcMain.handle(channel, handler);
      registeredChannels.push(channel);
    }
  }

  const initialApplyPromise = applyProxy();

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;
    if(app && typeof app.removeListener === 'function') {
      app.removeListener('login', handleAppLogin);
    }
    if(ipcMain && typeof ipcMain.removeHandler === 'function') {
      for(const channel of registeredChannels) {
        ipcMain.removeHandler(channel);
      }
    }
    registeredChannels.length = 0;
    managedSessions.clear();
  }

  return {
    applyProxy,
    attachSession,
    deleteProxy,
    destroy,
    getState,
    initialApplyPromise,
    prefsPath: resolvedPrefsPath,
    saveProxy,
    setActive,
    setEnabled,
    testProxy
  };
}

module.exports = {
  buildProxyRules,
  createProxyManager,
  DEFAULT_PROXY_PREFS,
  DEFAULT_TEST_TIMEOUT_MS,
  loadProxyPrefs,
  normalizeProxyProfile,
  PROXY_CHANNELS,
  PROXY_PREFS_FILENAME,
  saveProxyPrefs,
  testProxyReachability,
  VALID_PROXY_TYPES
};
