import {androidUpdatePath, androidWorker, isAndroidHost, isNewerBuild, pagesBase} from '@/ugram/androidUpdate';
import {appAssetCache} from '@lib/constants';
import {getAppBasePath} from '@helpers/appRouter';
import {toastNew} from '@components/toast';

export const REMOTE_VERSION_MANIFEST_URL = pagesBase + 'version.json';
export const DEFAULT_RELEASES_URL = 'https://github.com/brauliobo/ugram/releases';
export const UPDATE_CHECK_INTERVAL_MS = 1800e3; // 30 minutes
export const INITIAL_UPDATE_CHECK_DELAY_MS = 15000;

function isValidVersionManifest(data) {
  return Boolean(
    data &&
    typeof data === 'object' &&
    typeof data.commit === 'string' &&
    /^[0-9a-f]{7,40}$/i.test(data.commit)
  );
}

async function fetchJsonManifest(url) {
  try {
    const res = await fetch(url, {cache: 'no-store', redirect: 'error'});
    if(!res || !res.ok || res.status !== 200) {
      return null;
    }
    const contentType = String(res.headers?.get?.('content-type') || '');
    if(contentType && !contentType.includes('json')) {
      return null;
    }
    const data = await res.json();
    return isValidVersionManifest(data) ? data : null;
  } catch(_err) {
    return null;
  }
}

export function detectUpdatePlatform() {
  if(typeof window === 'undefined') {
    return 'web';
  }
  if(typeof window.ugramDesktop?.updater?.check === 'function') {
    return 'electron';
  }
  if(isAndroidHost()) {
    return 'android';
  }
  return 'web';
}

export function createUgramUpdateController({onUpdateAvailable} = {}) {
  let localManifest = null;
  let latestUpdate = null;
  let intervalId = null;
  let initialTimerId = null;
  let applying = false;
  let disposed = false;

  const getLocalVersionUrl = () => `${getAppBasePath()}version.json`;

  async function ensureLocalManifest() {
    if(localManifest) {
      return localManifest;
    }
    localManifest = await fetchJsonManifest(getLocalVersionUrl());
    return localManifest;
  }

  async function checkForUpdate() {
    if(disposed) {
      return {available: false};
    }
    const platform = detectUpdatePlatform();

    if(platform === 'electron') {
      try {
        const result = await window.ugramDesktop.updater.check();
        if(result?.available) {
          latestUpdate = {...result, platform};
          onUpdateAvailable?.(latestUpdate);
          stopPolling();
        }
        return result || {available: false};
      } catch(_err) {
        return {available: false};
      }
    }

    const local = await ensureLocalManifest();
    if(!local) {
      return {available: false};
    }

    const remoteUrl = platform === 'android' ? REMOTE_VERSION_MANIFEST_URL : getLocalVersionUrl();
    const remote = await fetchJsonManifest(remoteUrl);
    if(!remote) {
      return {available: false};
    }

    const available = platform === 'android' ? isNewerBuild(local, remote) :
      remote.commit.toLowerCase() !== local.commit.toLowerCase();
    const result = {
      available,
      platform,
      currentCommit: local.commit,
      latestCommit: remote.commit,
      currentVersion: local.version || '',
      latestVersion: remote.version || '',
      releaseUrl: remote.releaseUrl || DEFAULT_RELEASES_URL,
      apkUrl: remote.apkUrl || remote.releaseUrl || DEFAULT_RELEASES_URL
    };
    if(available) {
      latestUpdate = result;
      onUpdateAvailable?.(result);
      stopPolling();
    }
    return result;
  }

  async function applyUpdate() {
    if(applying) {
      return {ok: false, reason: 'already_updating'};
    }
    applying = true;
    const platform = latestUpdate?.platform || detectUpdatePlatform();
    try {
      if(platform === 'electron' && typeof window.ugramDesktop?.updater?.apply === 'function') {
        toastNew({langPackKey: 'Updating', langPackArguments: []});
        const res = await window.ugramDesktop.updater.apply();
        if(!res?.ok) {
          toastNew({
            langPackKey: 'Error.AnError',
            langPackArguments: []
          });
        }
        return res;
      }

      if(platform === 'android') {
        toastNew({langPackKey: 'Updating', langPackArguments: []});
        try {
          const base = getAppBasePath();
          const worker = navigator.serviceWorker?.controller;
          if(worker?.scriptURL !== new URL(base + androidWorker, location.origin).href || !latestUpdate) {
            throw new Error('Android update worker unavailable');
          }
          const response = await fetch(base + androidUpdatePath, {method: 'POST', body: latestUpdate.latestCommit});
          if(!response.ok) throw new Error('Failed to install Android web build');
          location.reload();
          return {ok: true, action: 'reloaded_android'};
        } catch(error) {
          console.error(error);
          toastNew({langPackKey: 'Error.AnError', langPackArguments: []});
          void checkForUpdate();
          return {ok: false, reason: 'update_failed'};
        }
      }

      // Web / PWA / GitHub Pages: refresh Service Worker, clear app-build, and reload cleanly at app base path
      try {
        if('serviceWorker' in navigator && typeof navigator.serviceWorker.getRegistrations === 'function') {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
        }
      } catch(_err) {}
      try {
        if(typeof caches !== 'undefined' && typeof caches.delete === 'function') {
          await caches.delete(appAssetCache);
        }
      } catch(_err) {}
      location.reload();
      return {ok: true, action: 'reloaded_web'};
    } finally {
      applying = false;
    }
  }

  function stopPolling() {
    if(initialTimerId) {
      clearTimeout(initialTimerId);
      initialTimerId = null;
    }
    if(intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  function start() {
    if(disposed || intervalId) {
      return;
    }
    void ensureLocalManifest();
    initialTimerId = setTimeout(() => {
      initialTimerId = null;
      void checkForUpdate();
    }, INITIAL_UPDATE_CHECK_DELAY_MS);
    intervalId = setInterval(() => {
      void checkForUpdate();
    }, UPDATE_CHECK_INTERVAL_MS);
  }

  function dispose() {
    disposed = true;
    stopPolling();
  }

  return {
    start,
    dispose,
    checkForUpdate,
    applyUpdate,
    getLatestUpdate: () => latestUpdate
  };
}
