import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build, loadEnv} from 'vite';

const integrationDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(integrationDir, '../../..');
const bundlesRoot = resolve(rootDir, 'tmp/vitest-int-bundles');
const latestFile = join(bundlesRoot, 'latest.json');

const CONFIG_INPUTS = [
  'vite.config.mjs',
  'vitest.integration.config.mjs',
  'package.json',
  'pnpm-lock.yaml',
  '.env',
  '.env.integration',
  'src/tests/integration/globalSetup.js',
  'src/tests/integration/workerEntry.js'
];

function hashBytes(bytes) {
  return createHash('sha1').update(bytes).digest('hex');
}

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
  } catch {
    return null;
  }
  if(!manifest?.fingerprint || !Array.isArray(manifest.inputs)) return null;
  const targetDir = join(bundlesRoot, manifest.fingerprint);
  if(!existsSync(join(targetDir, 'worker/worker.mjs')) || !existsSync(join(targetDir, 'app/app.mjs'))) {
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
      const fresh = hashFile(full);
      entries.push([item.path, fresh]);
    }
  }
  const currentFingerprint = computeFingerprintFromEntries(entries);
  return currentFingerprint === manifest.fingerprint ? targetDir : null;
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
    .filter((p) => p && p.name !== 'tweb-dev-checks' && p.name !== 'font-assets' && p.name !== 'handlebars');

  const recordedInputs = new Map();
  const recordFile = (id) => {
    const clean = id.split('?')[0];
    if(!clean.startsWith('/') || clean.startsWith('\0') || clean.includes('/node_modules/')) return;
    if(!recordedInputs.has(clean) && existsSync(clean) && statSync(clean).isFile()) {
      recordedInputs.set(clean, hashFile(clean));
    }
  };

  const integrationPlugins = [
    ...basePlugins,
    {
      name: 'track-build-inputs',
      enforce: 'pre',
      load(id) {
        recordFile(id);
      }
    },
    {
      name: 'stub-css',
      enforce: 'pre',
      resolveId(id) {
        if(id.includes('type=style') || /\.(s?css|sass)(\?|$)/.test(id)) {
          return id.includes('.module.') ? '\0noop-css-module.js' : '\0noop-css.js';
        }
      },
      load(id) {
        if(id === '\0noop-css.js') return 'export default ""';
        if(id === '\0noop-css-module.js') {
          return 'export default new Proxy(Object.create(null), { get: (_, k) => String(k) })';
        }
      }
    },
    {
      name: 'stub-worker-urls',
      enforce: 'pre',
      resolveId(id) {
        const match = /[?&](worker|sharedworker)\b/.exec(id);
        if(match) {
          const kind = /[?&]url\b/.test(id) ? 'url' : match[1];
          const base = id.split('?')[0].split('/').pop().replace(/\.[cm]?[jt]s$/, '.js');
          return `\0noop-worker-${kind}:${base}`;
        }
      },
      load(id) {
        if(id.startsWith('\0noop-worker-url:')) {
          const name = id.slice('\0noop-worker-url:'.length);
          return `export default ${JSON.stringify('/' + name)}`;
        }
        if(id.startsWith('\0noop-worker-worker:')) {
          const name = id.slice('\0noop-worker-worker:'.length);
          return `export default function WorkerCtor(opts) { return new Worker(${JSON.stringify('/' + name)}, opts); }`;
        }
        if(id.startsWith('\0noop-worker-sharedworker:')) {
          const name = id.slice('\0noop-worker-sharedworker:'.length);
          return `export default function SharedWorkerCtor(opts) { return new SharedWorker(${JSON.stringify('/' + name)}, opts); }`;
        }
      },
      transform(code) {
        if(!code.includes('import.meta.url') || !code.includes('new URL')) return null;
        return code.replace(
          /new\s+URL\(\s*(['"][^'"]+\.js['"])\s*,\s*import\.meta\.url\s*\)/g,
          (_, s) => `new URL(${s}, "http://localhost/src/")`
        );
      }
    },
    {
      name: 'no-hmr',
      enforce: 'pre',
      transform: (code) => code.includes('import.meta.hot') ? code.replaceAll('import.meta.hot', '(void 0)') : null
    }
  ];

  const common = {
    configFile: false,
    root: rootDir,
    mode: 'integration',
    logLevel: 'silent',
    define,
    resolve: viteConfig.resolve,
    plugins: integrationPlugins
  };

  collectConfigFiles(recordedInputs);

  await Promise.all([
    build({
      ...common,
      build: {
        outDir: join(stageDir, 'worker'),
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: false,
        target: 'node22',
        lib: {entry: resolve(integrationDir, 'workerEntry.js'), formats: ['es'], fileName: () => 'worker.mjs'},
        rolldownOptions: {
          external: [/^node:/, 'fake-indexeddb', 'jsdom'],
          output: {codeSplitting: false}
        }
      }
    }),
    build({
      ...common,
      build: {
        outDir: join(stageDir, 'app'),
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: false,
        target: 'node22',
        lib: {entry: resolve(rootDir, 'src/index.js'), formats: ['es'], fileName: () => 'app.mjs'},
        rolldownOptions: {
          external: [/^node:/, 'fake-indexeddb', 'jsdom'],
          output: {
            codeSplitting: true,
            chunkFileNames: 'chunks/[name]-[hash].mjs'
          }
        }
      }
    })
  ]);

  // Verify no reported input was edited while the build was reading it.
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
        } catch {}
      }
      rmSync(full, {recursive: true, force: true});
      continue;
    }
    try {
      if(statSync(full).mtimeMs < cutoffMs) {
        rmSync(full, {recursive: true, force: true});
      }
    } catch {}
  }
}

async function warmTransformCache(project, bundleDir) {
  const fetcher = project?._fetcher;
  const environment = project?.vite?.environments?.client;
  if(!fetcher || !environment) return;

  const files = [
    join(bundleDir, 'worker/worker.mjs'),
    join(bundleDir, 'app/app.mjs')
  ];
  const chunksDir = join(bundleDir, 'app/chunks');
  if(existsSync(chunksDir)) {
    for(const name of readdirSync(chunksDir)) {
      if(name.endsWith('.mjs')) {
        files.push(join(chunksDir, name));
      }
    }
  }
  await Promise.all(files.map((file) => {
    const url = '/' + relative(rootDir, file);
    return fetcher(url, undefined, environment, true, {cached: false}).catch(() => {});
  }));
}

export async function setup(project) {
  mkdirSync(bundlesRoot, {recursive: true});
  const cachedDir = checkCachedBundle();
  if(cachedDir) {
    process.env.UGRAM_INT_BUNDLE_DIR = cachedDir;
    return;
  }

  // Clean up old bundle directory name from earlier harness iterations if present.
  rmSync(resolve(rootDir, 'tmp/vitest-int-bundle'), {recursive: true, force: true});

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

    await warmTransformCache(project, targetDir);

    const tmpLatest = join(bundlesRoot, `.latest-${process.pid}-${Date.now()}.json`);
    writeFileSync(tmpLatest, JSON.stringify({fingerprint, inputs: manifestInputs}));
    renameSync(tmpLatest, latestFile);
    pruneOldBundles(fingerprint);
    process.env.UGRAM_INT_BUNDLE_DIR = targetDir;
    return;
  }
}
