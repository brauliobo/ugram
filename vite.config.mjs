import {providerRoot} from './src/startup/provider.mjs';
import {defineConfig, normalizePath} from 'vite';
import vuePlugin from '@vitejs/plugin-vue';
import * as vueCompilerSfc from '@vue/compiler-sfc';
import handlebars from 'vite-plugin-handlebars';
import basicSsl from '@vitejs/plugin-basic-ssl';
import path, {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {copyFileSync, existsSync, readFileSync} from 'node:fs';
import {watchLangFile} from './watch-lang.js';
import devChecks from './scripts/dev-checks.mjs';
import fontAssetsPlugin from './scripts/font-assets-plugin.mjs';
import responsiveSassImporter from './scripts/responsive-sass-importer.mjs';

const rootDir = resolve(path.dirname(fileURLToPath(import.meta.url)));
const certsDir = path.join(rootDir, 'certs');
const ENV_LOCAL_FILE_PATH = path.join(rootDir, '.env.local');
const LANG_PACK_LOCAL_FILE_PATH = path.join(rootDir, 'src', 'langPackLocalVersion.js');
const isDEV = process.env.NODE_ENV === 'development';
if(!existsSync(LANG_PACK_LOCAL_FILE_PATH)) {
  copyFileSync(path.join(rootDir, 'src', 'langPackLocalVersion.example.js'), LANG_PACK_LOCAL_FILE_PATH);
}

if(isDEV) {
  if(!existsSync(ENV_LOCAL_FILE_PATH)) {
    copyFileSync(path.join(rootDir, '.env.local.example'), ENV_LOCAL_FILE_PATH);
  }

  watchLangFile();
}

const handlebarsPlugin = handlebars({
  context: {
    title: 'Ugram',
    description: 'Ugram — fast multi-modal Telegram web, desktop & Android client with Vue Vapor, local privacy, and Rails-style routing.',
    url: 'https://brauliobo.github.io/ugram/',
    origin: 'https://brauliobo.github.io/ugram/'
  }
});

const USE_SSL = false;
const USE_SIGNED_CERTS = USE_SSL && true;
const USE_SELF_SIGNED_CERTS = USE_SSL && false;

// * mkdir certs; cd certs
// * mkcert web.telegram.org
// * chmod 644 web.telegram.org-key.pem
// * nano /etc/hosts
// * 127.0.0.1 web.telegram.org
const host = USE_SSL ? 'web.telegram.org' : 'localhost';

// HTTP/2 for `pnpm start`. Vite serves dev modules unbundled — one request per module —
// and over http/1.1 the browser's ~6-connections-per-origin cap serialises the hundreds
// of module requests into a slow waterfall (lots of "pending"). Enabling https flips the
// dev server to HTTP/2, which multiplexes them all over one connection and kills the
// waterfall. Use mkcert, NOT a self-signed cert: tweb's ServiceWorker refuses to register
// on an untrusted cert. One-time setup:  mkcert -install && (cd certs && mkcert localhost)
// Auto-enabled once the cert exists; off under TWEB_PREVIEW (the merged preview config
// must stay on http for its tooling) and off until the cert is present (no cert → today's
// plain-http dev, unchanged).
const DEV_HTTP2_KEY = path.join(certsDir, 'localhost-key.pem');
const DEV_HTTP2_CERT = path.join(certsDir, 'localhost.pem');
const USE_DEV_HTTP2 = !USE_SSL && !process.env.TWEB_PREVIEW && !process.env.VITEST &&
  existsSync(DEV_HTTP2_KEY) && existsSync(DEV_HTTP2_CERT);

const serverOptions = {
  host,
  port: USE_SSL ? 443 : 8080,
  watch: {
    // NB: anchor on rootDir. A worktree checkout's own path contains
    // ".claude/worktrees/<name>/", so a bare '**/.claude/**' glob would also match
    // the worktree's OWN src and silently disable all HMR there. Anchoring ignores
    // only this checkout's .claude (and, from the main repo, the worktrees inside it).
    ignored: [resolve(rootDir, '.claude') + '/**']
  },
  sourcemapIgnoreList(sourcePath, sourcemapPath) {
    return sourcePath.includes('node_modules') ||
      sourcePath.includes('logger') ||
      sourcePath.includes('eventListenerBase');
  },
  https: USE_SIGNED_CERTS ? {
    key: path.join(certsDir, host + '-key.pem'),
    cert: path.join(certsDir, host + '.pem')
  } : USE_DEV_HTTP2 ? {
    key: readFileSync(DEV_HTTP2_KEY),
    cert: readFileSync(DEV_HTTP2_CERT)
  } : undefined
};

const NO_MINIFY = false;
const USE_SOURCEMAP = process.env.NO_SOURCEMAP !== '1';
const BASIC_SSL_CONFIG = USE_SELF_SIGNED_CERTS ? {
  name: host,
  certDir: certsDir
} : undefined;

const ADDITIONAL_ALIASES = {
  '@provider': resolve(rootDir, providerRoot),
  '@backend': resolve(rootDir, 'src/backend'),
  '@components': resolve(rootDir, 'src/components'),
  '@helpers': resolve(rootDir, 'src/helpers'),
  '@hooks': resolve(rootDir, 'src/hooks'),
  '@stores': resolve(rootDir, 'src/stores'),
  '@lib': resolve(rootDir, 'src/lib'),
  '@appManagers': resolve(rootDir, 'src/lib/appManagers'),
  '@richTextProcessor': resolve(rootDir, 'src/lib/richTextProcessor'),
  '@environment': resolve(rootDir, 'src/environment'),
  '@customEmoji': resolve(rootDir, 'src/lib/customEmoji'),
  '@config': resolve(rootDir, 'src/config'),
  '@vendor': resolve(rootDir, 'src/vendor'),
  '@': resolve(rootDir, 'src')
};
const VUE_VAPOR_RUNTIME = resolve(
  rootDir,
  isDEV || process.env.VITEST
    ? 'node_modules/vue/dist/vue.runtime-with-vapor.esm-browser.js'
    : 'node_modules/vue/dist/vue.runtime-with-vapor.esm-browser.prod.js'
);

const startupChunks = new Map();
const startupPhases = [
  ['main', 'src/startup/main.js'],
  ['account', 'src/lib/apiManagerProxy.js', `${providerRoot}/pageAccount.js`],
  ['application', 'src/index.js'],
  ['messaging', 'src/pages/bootstrapIm.js']
];

export default defineConfig({
  plugins: [
    {
      name: 'startup-chunks',
      apply: 'build',
      buildEnd(error) {
        startupChunks.clear();
        if(error) return;
        const dependencies = (...entries) => {
          const ids = new Set(entries.map((entry) => normalizePath(resolve(rootDir, entry))));
          for(const id of ids) {
            for(const dependency of this.getModuleInfo(id)?.importedIds || []) ids.add(dependency);
          }
          return ids;
        };
        const shell = dependencies('src/startup/shellHost.js');
        for(const [phase, ...entries] of startupPhases) {
          for(const id of dependencies(...entries)) {
            if(!startupChunks.has(id)) startupChunks.set(id, shell.has(id) ? `shared-${phase}` : phase);
          }
        }
      }
    },
    {
      name: 'app-assets',
      config: () => ({define: {'import.meta.env.APP_ASSETS': 'true'}}),
      apply: 'build',
      enforce: 'post',
      generateBundle(_, bundle) {
        const files = Object.keys(bundle).filter(name => /\.(js|css|html|woff2?|ttf|wasm|png|svg|ico|json)$/.test(name));
        this.emitFile({type: 'asset', fileName: 'app-assets.json', source: JSON.stringify(files)});
      }
    },
    process.env.VITEST || process.env.TWEB_PREVIEW ? undefined : devChecks(rootDir),
    fontAssetsPlugin(),
    vuePlugin({
      compiler: vueCompilerSfc,
      features: {
        vapor: true
      }
    }),
    handlebarsPlugin,
    USE_SELF_SIGNED_CERTS ? basicSsl(BASIC_SSL_CONFIG) : undefined,
    // Only emit the bundle treemap (stats.html) when explicitly analyzing (ANALYZE=1):
    // it adds build time and writes a ~1.3MB file that otherwise gets globbed into the
    // dep scan. Run `ANALYZE=1 pnpm build` to generate it.
    process.env.ANALYZE ? import('rollup-plugin-visualizer').then(({visualizer}) => visualizer({
      gzipSize: true,
      template: 'treemap'
    })) : undefined
  ].filter(Boolean),
  test: {
    // include: ['**/*.{test,spec}.?(c|m)[jt]s?(x)'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      // git worktrees live here with their own copies of every test file —
      // without this, `pnpm test <pattern>` runs each match N+1 times at once
      '**/.claude/**',
      '**/cypress/**',
      '**/.{idea,git,cache,output,temp}/**',
      '**/{karma,rollup,webpack,vite,vitest,jest,ava,babel,nyc,cypress,tsup,build}.config.*',
      '**/solid/**',
      // Playwright browser specs live here and must not be run by vitest (jsdom)
      '**/e2e/**',
      // Electron Playwright specs have their own runner and desktop fixture
      '**/e2e-electron/**',
      // Integration tests boot the whole app and run with vitest.integration.config.mjs
      '**/tests/integration/**'
    ],
    environment: 'jsdom',
    // otherwise, solid would be loaded twice:
    // deps: {registerNodeLoader: true},
    pool: 'forks',
    globals: true,
    setupFiles: ['./src/tests/setup.js']
  },
  server: serverOptions,
  base: '',
  // Pin the dep-optimizer's scan to the real entry (index.html → src/startup/main.js).
  // Otherwise Vite auto-globs every *.html (stats.html, public/*.html, the icomoon
  // demo.html) as scan entries, and a parse error in any of them (e.g. the stale
  // public/*.js build artifacts with merge-conflict markers) aborts the whole scan
  // and disables dependency pre-bundling — making cold dev loads slow and reload-prone.
  optimizeDeps: {
    entries: ['index.html', 'shell.html']
  },
  build: {
    target: 'es2020',
    // `es2020` says nothing about browsers, so lightningcss falls back to a target old enough to
    // lower every logical property into a pair of `:lang()` rules — 13680 of them, emitted after
    // the block they came from and with a higher specificity, so a physical `left`/`margin-left`
    // authored alongside `inset-inline-*` silently loses (that is what pinned the emoji panel to
    // the window edge in a built bundle only). These are the versions that support logical
    // properties natively, so lightningcss leaves them alone; RTL runs off `documentElement.dir`,
    // which index.ts sets on every language, not off `:lang()`.
    cssTarget: ['chrome87', 'edge87', 'firefox78', 'safari14.1'],
    sourcemap: USE_SOURCEMAP,
    reportCompressedSize: false,
    assetsDir: '',
    copyPublicDir: false,
    emptyOutDir: true,
    modulePreload: {
      polyfill: false,
      resolveDependencies: (_, deps, {hostType}) => hostType === 'html' ? deps : []
    },
    minify: NO_MINIFY ? false : undefined,
    rolldownOptions: {
      input: {
        main: resolve(rootDir, 'index.html'),
        shell: resolve(rootDir, 'shell.html')
      },
      output: {
        sourcemapIgnoreList: serverOptions.sourcemapIgnoreList,
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            {
              name: 'vendor-vue',
              test: /node_modules[\\/]@?vue/,
              priority: 40
            },
            {name: (id) => startupChunks.get(id)}
          ]
        }
      }
    }
  },
  worker: {
    format: 'es'
  },
  css: {
    devSourcemap: true,
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler',
        importers: [responsiveSassImporter]
      }
    }
  },
  resolve: {
    alias: [
      {find: /^vue$/, replacement: VUE_VAPOR_RUNTIME},
      ...Object.entries(ADDITIONAL_ALIASES).map(([find, replacement]) => ({find, replacement}))
    ]
  }
});
