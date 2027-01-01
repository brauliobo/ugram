import {realpathSync} from 'node:fs';
import {join} from 'node:path';
import {defineConfig, mergeConfig} from 'vite';
import config from './vite.config.mjs';

/**
 * High level integration tests: the real app against the mock Telegram server.
 * `mode` is not `test`, so no product code takes its unit test branch.
 */
export default mergeConfig({...config, test: undefined}, defineConfig({
  // `node_modules` may be a link to another checkout (see scripts/integration-base.sh).
  server: {fs: {allow: ['.', realpathSync('node_modules')]}},
  plugins: [
    {
      name: 'integration-bundle-entry',
      enforce: 'pre',
      resolveId(id) {
        const dir = process.env.UGRAM_INT_BUNDLE_DIR;
        if(!dir) return;
        if(id === '@ugram-int-bundle/worker') return join(dir, 'worker/worker.mjs');
        if(id === '@ugram-int-bundle/app') return join(dir, 'app/app.mjs');
      }
    },
    {
      // Vitest offers a partial `import.meta.hot`; as in a build, the app must see none.
      name: 'no-hmr',
      enforce: 'pre',
      transform: (code) => code.includes('import.meta.hot') ? code.replaceAll('import.meta.hot', '(void 0)') : null
    }
  ],
  test: {
    include: ['src/tests/integration/**/*.test.js'],
    environment: 'jsdom',
    env: {MODE: 'integration'},
    environmentOptions: {jsdom: {url: 'http://localhost/', pretendToBeVisual: true}},
    pool: 'forks',
    server: {
      deps: {
        external: [/vitest-int-bundles/]
      }
    },
    globals: true,
    disableConsoleIntercept: true,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    globalSetup: ['./src/tests/integration/globalSetup.js'],
    setupFiles: ['./src/tests/integration/browser.js']
  }
}));
