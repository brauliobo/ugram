import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeSync
} from 'node:fs';
import {join, resolve} from 'node:path';
import {build, loadEnv} from 'vite';

const FINGERPRINT_PATHS = [
  'src',
  'public',
  'scripts',
  'e2e/integration',
  'index.html',
  'shell.html',
  'package.json',
  'pnpm-lock.yaml',
  'watch-lang.js',
  'vite.config.mjs',
  'vite.integration.config.mjs',
  'vitest.integration.config.mjs',
  'playwright.integration.config.mjs',
  '.env',
  '.env.integration',
  '.env.local'
];

export function computeSourceFingerprint(rootDir) {
  const raw = execFileSync(
    'git',
    ['ls-files', '-co', '--exclude-standard', '-z', '--', ...FINGERPRINT_PATHS],
    {cwd: rootDir, maxBuffer: 32 * 1024 * 1024}
  );
  const files = [...new Set(raw.toString('utf8').split('\0').filter(Boolean))].sort();
  const hash = createHash('sha1');

  for(const rel of files) {
    hash.update(rel);
    hash.update('\0');
    const full = resolve(rootDir, rel);
    try {
      const st = lstatSync(full);
      if(st.isFile()) {
        hash.update(readFileSync(full));
      } else if(st.isSymbolicLink()) {
        hash.update('LINK:' + readlinkSync(full));
      } else if(st.isDirectory()) {
        const rev = existsSync(join(full, '.git')) ?
          execFileSync('git', ['-C', full, 'rev-parse', 'HEAD']).toString('utf8').trim() :
          'DIR';
        hash.update(rev);
      } else {
        hash.update('OTHER');
      }
    } catch(err) {
      if(err.code !== 'ENOENT') throw err;
      hash.update('MISSING');
    }
    hash.update('\0');
  }

  const modulesYaml = resolve(rootDir, 'node_modules/.modules.yaml');
  if(existsSync(modulesYaml)) {
    hash.update('node_modules/.modules.yaml\0');
    hash.update(readFileSync(realpathSync(modulesYaml)));
    hash.update('\0');
  }

  return hash.digest('hex');
}

function hasAllFiles(dir, requiredFiles) {
  return requiredFiles.every((rel) => existsSync(join(dir, rel)));
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch(err) {
    if(err.code === 'EPERM') return true;
    if(err.code === 'ESRCH') return false;
    throw err;
  }
}

async function withBuildLock(lockPath, fn) {
  const deadline = Date.now() + 180_000;
  while(true) {
    try {
      const fd = openSync(lockPath, 'wx');
      try {
        writeSync(fd, String(process.pid));
      } finally {
        closeSync(fd);
      }
      break;
    } catch(err) {
      if(err.code !== 'EEXIST') throw err;
      let ownerPid = 0;
      try {
        ownerPid = Number(readFileSync(lockPath, 'utf8').trim());
      } catch(readErr) {
        if(readErr.code === 'ENOENT') continue;
      }
      if(ownerPid > 0 && !isProcessAlive(ownerPid)) {
        try {
          unlinkSync(lockPath);
        } catch(unlinkErr) {
          if(unlinkErr.code !== 'ENOENT') throw unlinkErr;
        }
        continue;
      }
      if(Date.now() >= deadline) {
        throw new Error(`Timed out waiting for integration bundle lock: ${lockPath}`);
      }
      await new Promise((resolveWait) => setTimeout(resolveWait, 100));
    }
  }

  try {
    return await fn();
  } finally {
    try {
      unlinkSync(lockPath);
    } catch(err) {
      if(err.code !== 'ENOENT') throw err;
    }
  }
}

function pruneOldBundles(bundlesRoot, keepFingerprint) {
  const cutoffMs = Date.now() - 60 * 60 * 1000;
  for(const entry of readdirSync(bundlesRoot, {withFileTypes: true})) {
    if(!entry.isDirectory()) continue;
    if(entry.name === keepFingerprint) continue;
    const full = join(bundlesRoot, entry.name);
    if(entry.name.startsWith('.tmp-')) {
      const pid = Number(entry.name.split('-')[1]);
      if(pid > 0 && isProcessAlive(pid)) continue;
      rmSync(full, {recursive: true, force: true});
      continue;
    }
    try {
      if(statSync(full).mtimeMs < cutoffMs) {
        rmSync(full, {recursive: true, force: true});
      }
    } catch(err) {
      if(err.code !== 'ENOENT') throw err;
    }
  }
}

export async function loadIntegrationEnv(rootDir) {
  const {default: viteConfig} = await import(resolve(rootDir, 'vite.config.mjs'));
  const env = loadEnv('integration', rootDir, 'VITE_');
  const define = {
    'import.meta.env.DEV': 'true',
    'import.meta.env.PROD': 'false',
    'import.meta.env.MODE': '"integration"',
    ...Object.fromEntries(Object.entries(env).map(([k, v]) => [`import.meta.env.${k}`, JSON.stringify(v)]))
  };
  return {viteConfig, define};
}

export async function ensureCachedBundle({rootDir, bundlesRoot, requiredFiles, createBuilds, label = 'integration'}) {
  mkdirSync(bundlesRoot, {recursive: true});
  const fingerprint = computeSourceFingerprint(rootDir);
  const targetDir = join(bundlesRoot, fingerprint);
  if(hasAllFiles(targetDir, requiredFiles)) {
    return targetDir;
  }

  return await withBuildLock(join(bundlesRoot, `.lock-${fingerprint}`), async() => {
    if(hasAllFiles(targetDir, requiredFiles)) {
      return targetDir;
    }

    const stageDir = join(bundlesRoot, `.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`);
    mkdirSync(stageDir, {recursive: true});
    const startedAt = Date.now();
    try {
      const {viteConfig, define} = await loadIntegrationEnv(rootDir);
      const configs = createBuilds({stageDir, rootDir, viteConfig, define});
      await Promise.all(configs.map((cfg) => build(cfg)));

      const after = computeSourceFingerprint(rootDir);
      if(after !== fingerprint) {
        throw new Error(`Source files changed during ${label} bundle build; rerun tests.`);
      }
      if(!hasAllFiles(stageDir, requiredFiles)) {
        throw new Error(`Incomplete ${label} bundle build in ${stageDir}`);
      }
      if(!existsSync(targetDir)) {
        renameSync(stageDir, targetDir);
      } else {
        rmSync(stageDir, {recursive: true, force: true});
      }
      const durationMs = Date.now() - startedAt;
      console.info(`[bundle:${label}] built ${fingerprint.slice(0, 8)} in ${durationMs}ms`);
    } catch(err) {
      rmSync(stageDir, {recursive: true, force: true});
      throw err;
    }

    pruneOldBundles(bundlesRoot, fingerprint);
    return targetDir;
  });
}
