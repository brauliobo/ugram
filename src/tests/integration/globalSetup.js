import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ensureCachedBundle} from './bundleCache.mjs';

const integrationDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(integrationDir, '../../..');
const bundlesRoot = resolve(rootDir, 'tmp/vitest-int-bundles');

function collectImportExpressions(node, out) {
  if(!node || typeof node !== 'object') return;
  if(node.type === 'ImportExpression') {
    out.push({start: node.start, end: node.end});
  }
  for(const value of Object.values(node)) {
    if(Array.isArray(value)) {
      for(const item of value) {
        collectImportExpressions(item, out);
      }
    } else if(value && typeof value.type === 'string') {
      collectImportExpressions(value, out);
    }
  }
}

function trackDynamicImportsPlugin() {
  return {
    name: 'track-dynamic-imports',
    renderChunk(code) {
      const expressions = [];
      collectImportExpressions(this.parse(code), expressions);
      if(!expressions.length) return null;
      expressions.sort((a, b) => b.start - a.start);
      let next = code;
      for(const {start, end} of expressions) {
        const expr = next.slice(start, end);
        next = `${next.slice(0, start)}(globalThis.__ugramTrackDynamicImport ? globalThis.__ugramTrackDynamicImport(${expr}) : ${expr})${next.slice(end)}`;
      }
      return {code: next, map: null};
    }
  };
}

function createVitestBuilds({stageDir, rootDir: root, viteConfig, define}) {
  const basePlugins = (viteConfig.plugins || [])
    .flat()
    .filter((p) => p && p.name !== 'tweb-dev-checks' && p.name !== 'font-assets' && p.name !== 'handlebars');

  const commonPlugins = [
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
    root,
    mode: 'integration',
    logLevel: 'silent',
    define,
    resolve: viteConfig.resolve
  };

  return [
    {
      ...common,
      plugins: commonPlugins,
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
    },
    {
      ...common,
      plugins: [...commonPlugins, trackDynamicImportsPlugin()],
      build: {
        outDir: join(stageDir, 'app'),
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: false,
        target: 'node22',
        lib: {entry: resolve(root, 'src/startup/page.js'), formats: ['es'], fileName: () => 'app.mjs'},
        rolldownOptions: {
          external: [/^node:/, 'fake-indexeddb', 'jsdom'],
          output: {
            codeSplitting: true,
            chunkFileNames: 'chunks/[name]-[hash].mjs'
          }
        }
      }
    }
  ];
}

export async function setup() {
  process.env.UGRAM_INT_BUNDLE_DIR = await ensureCachedBundle({
    rootDir,
    bundlesRoot,
    requiredFiles: ['worker/worker.mjs', 'app/app.mjs'],
    createBuilds: createVitestBuilds,
    label: 'vitest'
  });
}
