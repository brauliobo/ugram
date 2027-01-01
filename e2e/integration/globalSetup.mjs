import {readdirSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ensureCachedBundle} from '../../src/tests/integration/bundleCache.mjs';

const integrationDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(integrationDir, '../..');
const bundlesRoot = resolve(rootDir, 'tmp/playwright-int-bundles');
const WORKER_SUFFIX = '/src/lib/mainWorker/index.worker.js';

function createPlaywrightBuilds({stageDir, rootDir: root, viteConfig, define}) {
  Object.assign(process.env, {NODE_ENV: 'integration', TWEB_PREVIEW: '1', NO_SOURCEMAP: '1'});
  const basePlugins = (viteConfig.plugins || [])
    .flat()
    .filter((p) => p && p.name !== 'tweb-dev-checks');

  const baseAliases = Array.isArray(viteConfig.resolve?.alias) ? viteConfig.resolve.alias : [];
  const resolveConfig = {
    ...viteConfig.resolve,
    alias: [
      ...baseAliases.filter((entry) => String(entry.find) !== String(/^vue$/)),
      {find: /^vue$/, replacement: resolve(root, 'node_modules/vue/dist/vue.runtime-with-vapor.esm-browser.js')}
    ]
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

  const common = {
    configFile: false,
    root,
    base: '/',
    mode: 'integration',
    logLevel: 'silent',
    define,
    css: viteConfig.css,
    resolve: resolveConfig,
    worker: {
      format: 'es',
      plugins: () => [mockTelegramPlugin]
    }
  };

  const worldDir = resolve(root, 'src/tests/telegramApi/world');
  const worldEntries = Object.fromEntries(
    readdirSync(worldDir)
      .filter((name) => name.endsWith('.js'))
      .map((name) => [`world/${name.slice(0, -3)}`, join(worldDir, name)])
  );

  return [
    {
      ...common,
      plugins: [...basePlugins, mockTelegramPlugin],
      build: {
        ...viteConfig.build,
        outDir: join(stageDir, 'web'),
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: false,
        rolldownOptions: {
          ...viteConfig.build?.rolldownOptions,
          input: {main: resolve(root, 'index.html'), shell: resolve(root, 'shell.html')}
        }
      }
    },
    {
      ...common,
      plugins: [],
      build: {
        outDir: join(stageDir, 'seed'),
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: false,
        target: 'es2020',
        lib: {entry: resolve(root, 'src/tests/telegramApi/seed.js'), formats: ['es'], fileName: () => 'seed.mjs'},
        rolldownOptions: {output: {codeSplitting: false}}
      }
    },
    {
      configFile: false,
      root,
      mode: 'integration',
      logLevel: 'silent',
      define,
      resolve: resolveConfig,
      plugins: [],
      build: {
        outDir: join(stageDir, 'node'),
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: false,
        target: 'node22',
        lib: {
          entry: {
            server: resolve(root, 'src/tests/telegramApi/server.js'),
            sessions: resolve(root, 'src/tests/telegramApi/sessions.js'),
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
    }
  ];
}

export async function ensurePlaywrightBundle() {
  const dir = await ensureCachedBundle({
    rootDir,
    bundlesRoot,
    requiredFiles: ['web/index.html', 'web/shell.html', 'seed/seed.mjs', 'node/server.mjs', 'node/sessions.mjs'],
    createBuilds: createPlaywrightBuilds,
    label: 'playwright'
  });
  process.env.UGRAM_PLAYWRIGHT_BUNDLE_DIR = dir;
  return dir;
}

export default async function globalSetup() {
  await ensurePlaywrightBundle();
}
