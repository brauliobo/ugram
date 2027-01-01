import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build, loadEnv} from 'vite';

const integrationDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(integrationDir, '../..');
const bundlesRoot = resolve(rootDir, 'tmp/playwright-int-bundles');
const latestFile = join(bundlesRoot, 'latest.json');
const WORKER_SUFFIX = '/src/lib/mainWorker/index.worker.js';

const CONFIG_INPUTS = [
  'vite.config.mjs',
  'vite.integration.config.mjs',
  'playwright.integration.config.mjs',
  'e2e/integration/globalSetup.mjs',
  'package.json',
  'pnpm-lock.yaml',
  '.env',
  '.env.integration'
];

const hashBytes = (bytes) => createHash('sha1').update(bytes).digest('hex');

function hashFile(fullPath) {
  const st = statSync(fullPath);
  return {size: st.size, mtimeMs: st.mtimeMs, sha1: hashBytes(readFileSync(fullPath))};
}

function computeFingerprintFromEntries(entries) {
  const sorted = [...entries].sort((a, b) => a[0].localeCompare(b[0]));
  const body = sorted.map(([path, info]) => `${path}:${info.sha1}`).join('\n');
  return hashBytes(Buffer.from(body));
}

function checkCachedBundle() {
  if(!existsSync(latestFile)) return null;
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(latestFile, 'utf8'));
  } catch(_err) {
    return null;
  }
  if(!manifest?.fingerprint || !Array.isArray(manifest.inputs)) return null;
  const targetDir = join(bundlesRoot, manifest.fingerprint);
  if(
    !existsSync(join(targetDir, 'web/index.html')) ||
    !existsSync(join(targetDir, 'seed/seed.mjs')) ||
    !existsSync(join(targetDir, 'node/server.mjs')) ||
    !existsSync(join(targetDir, 'node/sessions.mjs'))
  ) {
    return null;
  }

  const entries = [];
  for(const item of manifest.inputs) {
    const full = item.absPath || resolve(rootDir, item.path);
    if(!existsSync(full)) return null;
    const st = statSync(full);
    if(st.size === item.size && st.mtimeMs === item.mtimeMs) {
      entries.push([item.path, item]);
    } else {
      entries.push([item.path, hashFile(full)]);
    }
  }
  return computeFingerprintFromEntries(entries) === manifest.fingerprint ? targetDir : null;
}

function resolveFileKey(fullPath) {
  return fullPath.startsWith(rootDir + '/') ? relative(rootDir, fullPath) : fullPath;
}

function collectConfigFiles(recorded) {
  for(const rel of CONFIG_INPUTS) {
    const full = resolve(rootDir, rel);
    if(existsSync(full) && !recorded.has(full)) {
      recorded.set(full, hashFile(full));
    }
  }
  const modulesYaml = resolve(rootDir, 'node_modules/.modules.yaml');
  if(existsSync(modulesYaml)) {
    const real = realpathSync(modulesYaml);
    if(!recorded.has(real)) {
      recorded.set(real, hashFile(real));
    }
  }
}

async function buildOnce(stageDir) {
  Object.assign(process.env, {NODE_ENV: 'integration', TWEB_PREVIEW: '1', NO_SOURCEMAP: '1'});
  const {default: viteConfig} = await import(resolve(rootDir, 'vite.config.mjs'));
  const env = loadEnv('integration', rootDir, 'VITE_');
  const define = {
    'import.meta.env.DEV': 'true',
    'import.meta.env.PROD': 'false',
    'import.meta.env.MODE': '"integration"',
    ...Object.fromEntries(Object.entries(env).map(([k, v]) => [`import.meta.env.${k}`, JSON.stringify(v)]))
  };

  const basePlugins = (viteConfig.plugins || [])
    .flat()
    .filter((p) => p && p.name !== 'tweb-dev-checks');

  const baseAliases = Array.isArray(viteConfig.resolve?.alias) ? viteConfig.resolve.alias : [];
  const resolveConfig = {
    ...viteConfig.resolve,
    alias: [
      ...baseAliases.filter((entry) => String(entry.find) !== String(/^vue$/)),
      {find: /^vue$/, replacement: resolve(rootDir, 'node_modules/vue/dist/vue.runtime-with-vapor.esm-browser.js')}
    ]
  };

  const recordedInputs = new Map();
  const recordFile = (id) => {
    const clean = id.split('?')[0];
    if(!clean.startsWith('/') || clean.startsWith('\0') || clean.includes('/node_modules/')) return;
    if(!recordedInputs.has(clean) && existsSync(clean) && statSync(clean).isFile()) {
      recordedInputs.set(clean, hashFile(clean));
    }
  };

  const trackInputsPlugin = {
    name: 'track-build-inputs',
    enforce: 'pre',
    load(id) {
      recordFile(id);
    }
  };

  const mockTelegramPlugin = {
    name: 'mock-telegram-api',
    transform(code, id) {
      if(id.split('?')[0].endsWith(WORKER_SUFFIX)) {
        return `${code}\nimport '/src/tests/telegramApi/browser/install.js';\n`;
      }
      return null;
    }
  };

  const workerPlugins = () => [trackInputsPlugin, mockTelegramPlugin];
  const nodePlugins = [trackInputsPlugin];
  const browserPlugins = [...basePlugins, trackInputsPlugin, mockTelegramPlugin];

  const common = {
    configFile: false,
    root: rootDir,
    base: '/',
    mode: 'integration',
    logLevel: 'silent',
    define,
    css: viteConfig.css,
    resolve: resolveConfig,
    worker: {
      format: 'es',
      plugins: workerPlugins
    }
  };

  const worldDir = resolve(rootDir, 'src/tests/telegramApi/world');
  const worldEntries = Object.fromEntries(
    readdirSync(worldDir)
      .filter((name) => name.endsWith('.js'))
      .map((name) => [`world/${name.slice(0, -3)}`, join(worldDir, name)])
  );

  collectConfigFiles(recordedInputs);

  await Promise.all([
    build({
      ...common,
      plugins: browserPlugins,
      build: {
        ...viteConfig.build,
        outDir: join(stageDir, 'web'),
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: false,
        rolldownOptions: {
          ...viteConfig.build?.rolldownOptions,
          input: {main: resolve(rootDir, 'index.html')}
        }
      }
    }),
    build({
      ...common,
      plugins: [trackInputsPlugin],
      build: {
        outDir: join(stageDir, 'seed'),
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: false,
        target: 'es2020',
        lib: {entry: resolve(rootDir, 'src/tests/telegramApi/seed.js'), formats: ['es'], fileName: () => 'seed.mjs'},
        rolldownOptions: {output: {codeSplitting: false}}
      }
    }),
    build({
      configFile: false,
      root: rootDir,
      mode: 'integration',
      logLevel: 'silent',
      define,
      resolve: resolveConfig,
      plugins: nodePlugins,
      build: {
        outDir: join(stageDir, 'node'),
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: false,
        target: 'node22',
        lib: {
          entry: {
            server: resolve(rootDir, 'src/tests/telegramApi/server.js'),
            sessions: resolve(rootDir, 'src/tests/telegramApi/sessions.js'),
            ...worldEntries
          },
          formats: ['es']
        },
        rolldownOptions: {
          external: [/^node:/],
          output: {
            entryFileNames: '[name].mjs',
            chunkFileNames: 'chunks/[name]-[hash].mjs'
          }
        }
      }
    })
  ]);

  const entries = [];
  const manifestInputs = [];
  for(const [absPath, builtInfo] of recordedInputs) {
    if(!existsSync(absPath)) {
      return {stale: true};
    }
    const afterInfo = hashFile(absPath);
    if(afterInfo.sha1 !== builtInfo.sha1) {
      return {stale: true};
    }
    const rel = resolveFileKey(absPath);
    entries.push([rel, builtInfo]);
    manifestInputs.push({
      path: rel,
      ...(rel === absPath ? {absPath} : {}),
      size: builtInfo.size,
      mtimeMs: builtInfo.mtimeMs,
      sha1: builtInfo.sha1
    });
  }

  manifestInputs.sort((a, b) => a.path.localeCompare(b.path));
  const fingerprint = computeFingerprintFromEntries(entries);
  return {stale: false, fingerprint, manifestInputs};
}

function pruneOldBundles(keepFingerprint) {
  const cutoffMs = Date.now() - 60 * 60 * 1000;
  for(const entry of readdirSync(bundlesRoot, {withFileTypes: true})) {
    if(!entry.isDirectory()) continue;
    if(entry.name === keepFingerprint) continue;
    const full = join(bundlesRoot, entry.name);
    if(entry.name.startsWith('.tmp-')) {
      const pid = Number(entry.name.split('-')[1]);
      if(pid > 0) {
        try {
          process.kill(pid, 0);
          continue;
        } catch(_err) {}
      }
      rmSync(full, {recursive: true, force: true});
      continue;
    }
    try {
      if(statSync(full).mtimeMs < cutoffMs) {
        rmSync(full, {recursive: true, force: true});
      }
    } catch(_err) {}
  }
}

export async function ensurePlaywrightBundle() {
  mkdirSync(bundlesRoot, {recursive: true});
  const cachedDir = checkCachedBundle();
  if(cachedDir) {
    process.env.UGRAM_PLAYWRIGHT_BUNDLE_DIR = cachedDir;
    return cachedDir;
  }

  while(true) {
    const stageDir = join(bundlesRoot, `.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`);
    mkdirSync(stageDir, {recursive: true});
    const result = await buildOnce(stageDir);
    if(result.stale) {
      rmSync(stageDir, {recursive: true, force: true});
      continue;
    }

    const {fingerprint, manifestInputs} = result;
    const targetDir = join(bundlesRoot, fingerprint);
    if(!existsSync(targetDir)) {
      try {
        renameSync(stageDir, targetDir);
      } catch(err) {
        rmSync(stageDir, {recursive: true, force: true});
        if(!existsSync(targetDir)) throw err;
      }
    } else {
      rmSync(stageDir, {recursive: true, force: true});
    }

    const tmpLatest = join(bundlesRoot, `.latest-${process.pid}-${Date.now()}.json`);
    writeFileSync(tmpLatest, JSON.stringify({fingerprint, inputs: manifestInputs}));
    renameSync(tmpLatest, latestFile);
    pruneOldBundles(fingerprint);
    process.env.UGRAM_PLAYWRIGHT_BUNDLE_DIR = targetDir;
    return targetDir;
  }
}

export default async function globalSetup() {
  await ensurePlaywrightBundle();
}
