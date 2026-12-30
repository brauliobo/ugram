import {spawn, spawnSync} from 'node:child_process';
import {existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, symlinkSync, unlinkSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {sendControlRequest} from '../lib/electronControlClient.mjs';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(MODULE_DIR, '..', '..');
const PACKAGED_APP_DIR = '/usr/lib/ugram';
const PACKAGED_METADATA_FILENAME = 'ugram-dev-control.json';

export function isProcessAlive(pid) {
  const num = Number(pid);
  if(!Number.isInteger(num) || num <= 0) {
    return false;
  }
  try {
    process.kill(num, 0);
    return true;
  } catch(error) {
    return error?.code === 'EPERM';
  }
}

export function getUserConfigDir(env = process.env, homeDir = os.homedir()) {
  if(env.XDG_CONFIG_HOME && env.XDG_CONFIG_HOME.trim()) {
    return path.join(env.XDG_CONFIG_HOME.trim(), 'ugram');
  }
  return path.join(homeDir, '.config', 'ugram');
}

export function getCandidateMetadataPaths({
  env = process.env,
  repoRoot = REPO_ROOT,
  homeDir = os.homedir()
} = {}) {
  const candidates = [];
  const pushUnique = (p) => {
    if(typeof p === 'string' && p.trim()) {
      const normalized = path.resolve(p.trim());
      if(!candidates.includes(normalized)) {
        candidates.push(normalized);
      }
    }
  };

  pushUnique(env.UGRAM_DEV_CONTROL_METADATA);
  pushUnique(env.UGRAM_ELECTRON_DEV_CONTROL_METADATA);
  pushUnique(path.join(getUserConfigDir(env, homeDir), PACKAGED_METADATA_FILENAME));
  pushUnique(path.join(repoRoot, 'tmp', 'electron-dev-control.json'));

  return candidates;
}

export function commandExists(bin, {spawnSyncImpl = spawnSync} = {}) {
  if(!bin) {
    return false;
  }
  if(bin.includes('/') || bin.includes('\\')) {
    return existsSync(bin);
  }
  const result = spawnSyncImpl('which', [bin], {stdio: 'ignore'});
  return result.status === 0;
}

export function resolveElectronBinary({
  env = process.env,
  repoRoot = REPO_ROOT,
  existsSyncImpl = existsSync,
  commandExistsImpl = commandExists
} = {}) {
  if(env.UGRAM_ELECTRON_BIN && env.UGRAM_ELECTRON_BIN.trim()) {
    return env.UGRAM_ELECTRON_BIN.trim();
  }

  for(const candidate of ['electron', 'electron44', 'electron40']) {
    if(commandExistsImpl(candidate)) {
      return candidate;
    }
  }

  const localBin = path.join(repoRoot, 'node_modules', '.bin', 'electron');
  if(existsSyncImpl(localBin)) {
    return localBin;
  }

  return null;
}

export function buildDisplayArgs(env = process.env) {
  const isWayland = Boolean(env.WAYLAND_DISPLAY) || env.XDG_SESSION_TYPE === 'wayland';
  if(isWayland) {
    return [
      '--class=ugram',
      '--ozone-platform=wayland',
      '--ozone-platform-hint=wayland',
      '--enable-features=WebRTCPipeWireCapturer',
      '--disable-features=Vulkan'
    ];
  }
  return ['--class=ugram'];
}

export function resolveLaunchSpec({
  env = process.env,
  repoRoot = REPO_ROOT,
  existsSyncImpl = existsSync,
  commandExistsImpl = commandExists
} = {}) {
  const explicitAppDir = env.UGRAM_APP_DIR && env.UGRAM_APP_DIR.trim()
    ? path.resolve(env.UGRAM_APP_DIR.trim())
    : null;

  let appEntry = null;
  let loadFromDist = false;

  if(explicitAppDir && existsSyncImpl(path.join(explicitAppDir, 'electron', 'main.js'))) {
    appEntry = explicitAppDir;
    loadFromDist = existsSyncImpl(path.join(explicitAppDir, 'dist', 'index.html'));
  } else if(existsSyncImpl(path.join(repoRoot, 'electron', 'main.js'))) {
    appEntry = repoRoot;
    loadFromDist = env.ELECTRON_LOAD_DIST === '1' || existsSyncImpl(path.join(repoRoot, 'dist', 'index.html'));
  } else if(existsSyncImpl(path.join(PACKAGED_APP_DIR, 'electron', 'main.js'))) {
    appEntry = PACKAGED_APP_DIR;
    loadFromDist = true;
  } else {
    throw new Error('Could not locate Ugram application entry (checked repo root and /usr/lib/ugram)');
  }

  const electronBin = resolveElectronBinary({
    env,
    repoRoot: appEntry,
    existsSyncImpl,
    commandExistsImpl
  });

  if(!electronBin) {
    throw new Error('No Electron binary found (checked UGRAM_ELECTRON_BIN, electron, electron44, electron40, node_modules/.bin/electron)');
  }

  const spawnEnv = {...env};
  delete spawnEnv.ELECTRON_RUN_AS_NODE;
  if(loadFromDist) {
    spawnEnv.ELECTRON_LOAD_DIST = '1';
  }

  return {
    electronBin,
    appEntry,
    loadFromDist,
    displayArgs: buildDisplayArgs(env),
    env:         spawnEnv
  };
}

export async function probeRunningInstance({
  candidatePaths = getCandidateMetadataPaths(),
  timeoutMs = 1500,
  readFileImpl = readFile,
  isProcessAliveImpl = isProcessAlive,
  sendControl = sendControlRequest
} = {}) {
  for(const metadataPath of candidatePaths) {
    let metadata;
    try {
      const raw = await readFileImpl(metadataPath, 'utf8');
      metadata = JSON.parse(raw);
    } catch(error) {
      continue;
    }

    if(!metadata?.host || !metadata?.port || !metadata?.path || !metadata?.token) {
      continue;
    }

    if(metadata.pid && !isProcessAliveImpl(metadata.pid)) {
      continue;
    }

    try {
      const windowState = await sendControl('window.getState', undefined, {
        metadataPath,
        timeoutMs
      });
      return {
        metadataPath,
        metadata,
        windowState
      };
    } catch(error) {
      continue;
    }
  }

  return null;
}

function isElfBinary(filePath, {readFileSyncImpl = readFileSync} = {}) {
  try {
    const header = readFileSyncImpl(filePath);
    return header.length >= 4 && header[0] === 0x7f && header[1] === 0x45 && header[2] === 0x4c && header[3] === 0x46;
  } catch(_err) {
    return false;
  }
}

export function resolveRealElectronElf(bin, {
  existsSyncImpl = existsSync,
  spawnSyncImpl = spawnSync,
  realpathSyncImpl = realpathSync,
  readFileSyncImpl = readFileSync
} = {}) {
  if(!bin || process.platform !== 'linux') {
    return null;
  }
  let fullPath = bin;
  if(!bin.includes('/')) {
    const res = spawnSyncImpl('which', [bin], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']});
    if(res.status !== 0 || !res.stdout?.trim()) {
      return null;
    }
    fullPath = res.stdout.trim();
  }
  try {
    fullPath = realpathSyncImpl(fullPath);
  } catch(_err) {
    return null;
  }
  if(isElfBinary(fullPath, {readFileSyncImpl})) {
    return {elfPath: fullPath, isArchWrapper: false};
  }
  const baseName = path.basename(fullPath);
  if(/^electron\d*$/.test(baseName)) {
    const archElf = path.join('/usr/lib', baseName, 'electron');
    if(existsSyncImpl(archElf) && isElfBinary(archElf, {readFileSyncImpl})) {
      return {elfPath: archElf, isArchWrapper: true};
    }
  }
  return null;
}

export function prepareBrandedElectronExec(electronBin, env = process.env, deps = {}) {
  if(process.platform !== 'linux') {
    return {execPath: electronBin, subprocessArgs: [], extraEnv: {}};
  }
  const resolved = resolveRealElectronElf(electronBin, deps);
  const packagedRuntimeBin = '/usr/lib/ugram/runtime/ugram';
  if(existsSync(packagedRuntimeBin)) {
    try {
      const runtimeStat = lstatSync(packagedRuntimeBin);
      const targetStat = resolved ? lstatSync(resolved.elfPath) : null;
      if(!targetStat || (runtimeStat.dev === targetStat.dev && runtimeStat.ino === targetStat.ino)) {
        return {
          execPath: packagedRuntimeBin,
          subprocessArgs: [],
          extraEnv: {
            ELECTRON_IS_DEV: env.ELECTRON_IS_DEV ?? '0',
            ELECTRON_FORCE_IS_PACKAGED: env.ELECTRON_FORCE_IS_PACKAGED ?? 'true'
          }
        };
      }
    } catch(_err) {
      // Fall through to symlink fallback.
    }
  }
  if(!resolved) {
    return {execPath: electronBin, subprocessArgs: [], extraEnv: {}};
  }
  try {
    const baseDir = (env.XDG_RUNTIME_DIR && env.XDG_RUNTIME_DIR.trim()) || os.tmpdir();
    const linkDir = path.join(baseDir, 'ugram-bin');
    const linkPath = path.join(linkDir, 'ugram');
    mkdirSync(linkDir, {recursive: true});
    try {
      lstatSync(linkPath);
      unlinkSync(linkPath);
    } catch(_err) {
      // Link did not exist yet.
    }
    symlinkSync(resolved.elfPath, linkPath);
    const extraEnv = resolved.isArchWrapper ? {
      ELECTRON_IS_DEV: env.ELECTRON_IS_DEV ?? '0',
      ELECTRON_FORCE_IS_PACKAGED: env.ELECTRON_FORCE_IS_PACKAGED ?? 'true'
    } : {};
    return {
      execPath: linkPath,
      subprocessArgs: [`--browser-subprocess-path=${linkPath}`],
      extraEnv
    };
  } catch(_err) {
    return {execPath: electronBin, subprocessArgs: [], extraEnv: {}};
  }
}

export function spawnDetachedUgram(launchSpec, extraElectronArgs = [], {spawnImpl = spawn} = {}) {
  const branded = launchSpec.brandedExec || prepareBrandedElectronExec(launchSpec.electronBin, launchSpec.env);
  const args = [
    ...branded.subprocessArgs,
    ...launchSpec.displayArgs,
    launchSpec.appEntry,
    ...extraElectronArgs
  ];

  const child = spawnImpl(branded.execPath, args, {
    env:      {...launchSpec.env, ...branded.extraEnv},
    detached: true,
    stdio:    'ignore'
  });
  child.unref?.();
  return {pid: child.pid ?? null, args};
}

export function runForegroundUgram(launchSpec, passthroughArgs = [], {spawnImpl = spawn} = {}) {
  const branded = launchSpec.brandedExec || prepareBrandedElectronExec(launchSpec.electronBin, launchSpec.env);
  const args = [
    ...branded.subprocessArgs,
    ...launchSpec.displayArgs,
    launchSpec.appEntry,
    ...passthroughArgs
  ];

  return new Promise((resolve, reject) => {
    const child = spawnImpl(branded.execPath, args, {
      env:   {...launchSpec.env, ...branded.extraEnv},
      stdio: 'inherit'
    });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      resolve({code: code ?? (signal ? 1 : 0), signal});
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitForTelegramReady(send, {timeoutMs = 20000, pollMs = 250} = {}) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  let authPageHits = 0;

  while(Date.now() < deadline) {
    try {
      const res = await send('renderer.evaluate', {
        target:     'telegram',
        expression: '({ready: Boolean(window.rootScope && window.rootScope.managers && window.rootScope.managers.appMessagesManager), authPage: Boolean(document.body && document.body.classList && document.body.classList.contains("has-auth-pages")), url: location.href})'
      }, {timeoutMs: Math.min(3000, Math.max(500, deadline - Date.now()))});
      const val = res?.value;
      if(val === true || val?.ready === true) {
        return true;
      }
      if(val?.authPage) {
        authPageHits += 1;
        if(authPageHits >= 2) {
          throw new Error(`Telegram is not logged in (showing login page at ${val.url || 'unknown'}). Sign in to Telegram in Ugram first.`);
        }
      } else {
        authPageHits = 0;
      }
    } catch(error) {
      if(error?.message?.startsWith('Telegram is not logged in')) {
        throw error;
      }
      lastError = error;
    }
    await sleep(pollMs);
  }

  throw new Error(`Timed out waiting for Telegram runtime to initialize${lastError ? ` (${lastError.message})` : ''}`);
}

export async function ensureRunning({
  focus = false,
  waitForWindow = true,
  waitForTelegram = false,
  timeoutMs = 25000,
  pollMs = 200,
  env = process.env,
  repoRoot = REPO_ROOT,
  candidatePaths,
  probeImpl = probeRunningInstance,
  resolveLaunchSpecImpl = resolveLaunchSpec,
  spawnDetachedImpl = spawnDetachedUgram,
  sendControl = sendControlRequest,
  sleepImpl = sleep
} = {}) {
  const paths = candidatePaths || getCandidateMetadataPaths({env, repoRoot});

  const makeSend = (metadataPath) => (method, params, opts = {}) => sendControl(method, params, {
    metadataPath,
    timeoutMs: opts.timeoutMs || 30000,
    ...opts
  });

  const applyFocus = async(send, windowState) => {
    if(!focus) {
      return windowState;
    }
    if(windowState?.minimized) {
      await send('window.restore').catch(() => {});
    }
    if(windowState && !windowState.visible) {
      await send('window.show').catch(() => {});
    }
    await send('window.focus').catch(() => {});
    return await send('window.getState').catch(() => windowState);
  };

  const existing = await probeImpl({candidatePaths: paths, timeoutMs: 1500, sendControl});
  if(existing) {
    const send = makeSend(existing.metadataPath);
    const windowState = await applyFocus(send, existing.windowState);
    if(waitForTelegram) {
      await waitForTelegramReady(send, {timeoutMs, pollMs});
    }
    return {
      reused:       true,
      metadataPath: existing.metadataPath,
      metadata:     existing.metadata,
      windowState,
      send
    };
  }

  const launchSpec = resolveLaunchSpecImpl({env, repoRoot});
  const extraArgs = ['--dev-control'];
  if(!focus) {
    extraArgs.push('--no-focus');
  }
  const spawned = spawnDetachedImpl(launchSpec, extraArgs);

  if(!waitForWindow) {
    return {
      reused:       false,
      launched:     true,
      pid:          spawned.pid,
      metadataPath: null,
      metadata:     null,
      windowState:  null,
      send:         null
    };
  }

  const deadline = Date.now() + timeoutMs;
  let active = null;

  while(Date.now() < deadline) {
    await sleepImpl(pollMs);
    active = await probeImpl({candidatePaths: paths, timeoutMs: 1500, sendControl});
    if(active) {
      break;
    }
  }

  if(!active) {
    throw new Error(`Timed out waiting ${timeoutMs}ms for Ugram window to load and expose dev control`);
  }

  const send = makeSend(active.metadataPath);

  // Wait for primary Telegram view load before returning to shell
  const remaining = Math.max(1000, deadline - Date.now());
  await send('view.waitReady', {target: 'telegram', timeoutMs: Math.min(remaining, 15000)}).catch(() => {});

  const windowState = await applyFocus(send, active.windowState);

  if(waitForTelegram) {
    await waitForTelegramReady(send, {
      timeoutMs: Math.max(3000, deadline - Date.now()),
      pollMs
    });
  }

  return {
    reused:       false,
    metadataPath: active.metadataPath,
    metadata:     active.metadata,
    windowState,
    send
  };
}
