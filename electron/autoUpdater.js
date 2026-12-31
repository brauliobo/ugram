const {execFile} = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');

const AUTO_UPDATE_CHANNELS = Object.freeze({
  check: 'ugram-update-check',
  apply: 'ugram-update-apply'
});

const REMOTE_VERSION_URL = 'https://brauliobo.github.io/ugram/version.json';
const RELEASES_URL = 'https://github.com/brauliobo/ugram/releases';

function execFileAsync(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(file, args, {timeout: 120000, ...options}, (error, stdout, stderr) => {
      if(error) {
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
        return;
      }
      resolve({stdout: String(stdout || ''), stderr: String(stderr || '')});
    });
  });
}

function isValidVersionManifest(data) {
  return Boolean(
    data &&
    typeof data === 'object' &&
    typeof data.commit === 'string' &&
    /^[0-9a-f]{7,40}$/i.test(data.commit)
  );
}

async function readLocalManifest(distPath) {
  if(!distPath) {
    return null;
  }
  try {
    const raw = await fs.readFile(path.join(distPath, 'version.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return isValidVersionManifest(parsed) ? parsed : null;
  } catch(_err) {
    return null;
  }
}

async function fetchRemoteManifest(fetchFn) {
  try {
    const res = await fetchFn(REMOTE_VERSION_URL, {cache: 'no-store'});
    if(!res?.ok) {
      return null;
    }
    const contentType = String(res.headers?.get?.('content-type') || '');
    if(contentType && !contentType.includes('json')) {
      return null;
    }
    const parsed = await res.json();
    return isValidVersionManifest(parsed) ? parsed : null;
  } catch(_err) {
    return null;
  }
}

async function isArchPackagedInstall(distPath) {
  if(process.platform !== 'linux') {
    return false;
  }
  const normalized = path.resolve(distPath || '');
  if(!normalized.startsWith('/usr/lib/ugram')) {
    return false;
  }
  try {
    await execFileAsync('pacman', ['-Q', 'ugram-git'], {timeout: 5000});
    return true;
  } catch(_err) {
    return false;
  }
}

function createAutoUpdater({
  ipcMain,
  app,
  net,
  distPath,
  openExternal,
  fetchFn = (url, opts) => (net?.fetch ? net.fetch(url, opts) : fetch(url, opts)),
  runCommand = execFileAsync
} = {}) {
  let applying = false;
  let lastCheck = null;

  async function check() {
    const [local, remote, isArchPkg] = await Promise.all([
      readLocalManifest(distPath),
      fetchRemoteManifest(fetchFn),
      isArchPackagedInstall(distPath)
    ]);
    const currentCommit = local?.commit || '';
    const latestCommit = remote?.commit || '';
    const available = Boolean(
      currentCommit &&
      latestCommit &&
      currentCommit.toLowerCase() !== latestCommit.toLowerCase()
    );
    const result = {
      available,
      currentCommit,
      latestCommit,
      currentVersion: local?.version || '',
      latestVersion: remote?.version || '',
      method: isArchPkg ? 'pacman' : 'release',
      releaseUrl: remote?.releaseUrl || RELEASES_URL
    };
    lastCheck = result;
    return result;
  }

  async function apply() {
    if(applying) {
      return {ok: false, reason: 'already_updating'};
    }
    applying = true;
    try {
      const state = lastCheck || await check();
      if(state.method === 'pacman') {
        // Try passwordless sudo first (configured on desktop/phoenix), then pkexec GUI prompt
        let upgraded = false;
        let lastError = null;
        try {
          await runCommand('sudo', ['-n', 'pacman', '-Sy', '--noconfirm', 'ugram-git']);
          upgraded = true;
        } catch(err) {
          lastError = err;
          try {
            await runCommand('pkexec', ['pacman', '-Sy', '--noconfirm', 'ugram-git']);
            upgraded = true;
          } catch(pkErr) {
            lastError = pkErr;
          }
        }
        if(upgraded) {
          setTimeout(() => {
            app?.relaunch?.();
            app?.exit?.(0);
          }, 250);
          return {ok: true, action: 'relaunching', method: 'pacman'};
        }
        return {
          ok: false,
          method: 'pacman',
          error: lastError?.stderr || lastError?.message || 'pacman upgrade failed'
        };
      }

      const targetUrl = state.releaseUrl || RELEASES_URL;
      openExternal?.(targetUrl);
      return {ok: true, action: 'opened_release', method: 'release', url: targetUrl};
    } finally {
      applying = false;
    }
  }

  if(ipcMain && typeof ipcMain.handle === 'function') {
    ipcMain.removeHandler?.(AUTO_UPDATE_CHANNELS.check);
    ipcMain.removeHandler?.(AUTO_UPDATE_CHANNELS.apply);
    ipcMain.handle(AUTO_UPDATE_CHANNELS.check, () => check());
    ipcMain.handle(AUTO_UPDATE_CHANNELS.apply, () => apply());
  }

  return {
    check,
    apply,
    destroy() {
      ipcMain?.removeHandler?.(AUTO_UPDATE_CHANNELS.check);
      ipcMain?.removeHandler?.(AUTO_UPDATE_CHANNELS.apply);
    }
  };
}

module.exports = {
  AUTO_UPDATE_CHANNELS,
  REMOTE_VERSION_URL,
  createAutoUpdater,
  isValidVersionManifest
};
