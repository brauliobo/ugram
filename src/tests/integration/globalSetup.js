import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build, loadEnv} from 'vite';

const integrationDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(integrationDir, '../../..');
const bundleDir = resolve(rootDir, 'tmp/vitest-int-bundle');
const stampFile = join(bundleDir, '.stamp');
const lockDir = resolve(rootDir, 'tmp/vitest-int-bundle.lock');

function collectEntries(dir, ignoreDirs, entries) {
  for(const entry of readdirSync(dir, {withFileTypes: true})) {
    const full = join(dir, entry.name);
    if(entry.isDirectory()) {
      if(!ignoreDirs.has(entry.name)) {
        collectEntries(full, ignoreDirs, entries);
      }
      continue;
    }
    if(/\.(test|spec)\.[cm]?[jt]sx?$/.test(entry.name)) {
      continue;
    }
    const st = statSync(full);
    entries.push(`${relative(rootDir, full)}:${st.size}:${st.mtimeMs}`);
  }
}

function computeSourceFingerprint() {
  const entries = [];
  for(const file of ['vite.config.mjs', 'vitest.integration.config.mjs', 'package.json', 'pnpm-lock.yaml', '.env', '.env.integration']) {
    const full = join(rootDir, file);
    if(existsSync(full)) {
      const st = statSync(full);
      entries.push(`${file}:${st.size}:${st.mtimeMs}`);
    }
  }
  collectEntries(join(rootDir, 'src'), new Set(['tests', 'scss', 'solid', 'opus-recorder']), entries);
  for(const file of [
    'src/tests/telegramApi/transport.js',
    'src/tests/telegramApi/seed.js',
    'src/tests/telegramApi/schema.js',
    'src/tests/telegramApi/codec.js',
    'src/tests/integration/workerEntry.js',
    'src/tests/integration/globalSetup.js'
  ]) {
    const full = join(rootDir, file);
    if(existsSync(full)) {
      const st = statSync(full);
      entries.push(`${file}:${st.size}:${st.mtimeMs}`);
    }
  }
  entries.sort();
  return createHash('sha1').update(entries.join('\n')).digest('hex');
}

async function acquireLock() {
  mkdirSync(resolve(rootDir, 'tmp'), {recursive: true});
  const pidFile = join(lockDir, 'pid');
  while(true) {
    try {
      mkdirSync(lockDir);
      writeFileSync(pidFile, String(process.pid));
      return;
    } catch(err) {
      if(err.code !== 'EEXIST') throw err;
      try {
        const owner = Number(readFileSync(pidFile, 'utf8'));
        if(owner > 0) {
          process.kill(owner, 0);
        } else {
          rmSync(lockDir, {recursive: true, force: true});
          continue;
        }
      } catch(checkErr) {
        if(checkErr.code === 'ESRCH' || checkErr.code === 'ENOENT') {
          rmSync(lockDir, {recursive: true, force: true});
          continue;
        }
      }
      await new Promise((r) => setTimeout(r, 50));
    }
  }
}

async function buildBundle() {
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

  const integrationPlugins = [
    ...basePlugins,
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
        if(/[?&](worker|sharedworker)\b/.test(id)) {
          const base = id.split('?')[0].split('/').pop().replace(/\.[cm]?[jt]s$/, '.js');
          return `\0noop-worker-url:${base}`;
        }
      },
      load(id) {
        if(id.startsWith('\0noop-worker-url:')) {
          const name = id.slice('\0noop-worker-url:'.length);
          return `export default ${JSON.stringify('/' + name)}`;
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
      name: 'eager-shared-media',
      enforce: 'pre',
      transform(code, id) {
        if(!id.split('?')[0].endsWith('/src/components/sidebarRight/tabs/sharedMediaTab.js')) return null;
        return `import initSharedMedia from './sharedMedia';\n` +
          code.replace("import('./sharedMedia')", 'Promise.resolve({default: initSharedMedia})');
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

  await Promise.all([
    build({
      ...common,
      build: {
        outDir: join(bundleDir, 'worker'),
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: true,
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
        outDir: join(bundleDir, 'app'),
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: true,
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
}

export async function setup() {
  await acquireLock();
  try {
    const fingerprint = computeSourceFingerprint();
    const ready = existsSync(stampFile) &&
      readFileSync(stampFile, 'utf8') === fingerprint &&
      existsSync(join(bundleDir, 'worker/worker.mjs')) &&
      existsSync(join(bundleDir, 'app/app.mjs'));
    if(!ready) {
      rmSync(bundleDir, {recursive: true, force: true});
      mkdirSync(bundleDir, {recursive: true});
      await buildBundle();
      writeFileSync(stampFile, fingerprint);
    }
    process.env.UGRAM_INT_BUNDLE_DIR = bundleDir;
  } finally {
    rmSync(lockDir, {recursive: true, force: true});
  }
}
