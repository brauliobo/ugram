import {realpathSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {defineConfig, mergeConfig} from 'vite';
import config from './vite.config.mjs';

const rootDir = dirname(fileURLToPath(import.meta.url));

/**
 * High level integration tests: the real app against the mock Telegram server.
 * `mode` is not `test`, so no product code takes its unit test branch.
 */
export default mergeConfig({...config, test: undefined}, defineConfig({
  // `node_modules` may be a link to another checkout (see scripts/integration-base.sh).
  server: {fs: {allow: ['.', realpathSync('node_modules')]}},
  plugins: [{
    // Vitest offers a partial `import.meta.hot`; as in a build, the app must see none.
    name: 'no-hmr',
    enforce: 'pre',
    transform: (code) => code.includes('import.meta.hot') ? code.replaceAll('import.meta.hot', '(void 0)') : null
  }],
  test: {
    include: ['src/tests/integration/**/*.test.js'],
    environment: 'jsdom',
    env: {MODE: 'integration'},
    environmentOptions: {jsdom: {url: 'http://localhost/', pretendToBeVisual: true}},
    pool: 'forks',
    globals: true,
    disableConsoleIntercept: true,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    globalSetup: ['./src/tests/integration/globalSetup.js'],
    setupFiles: ['./src/tests/integration/browser.js'],
    experimental: {
      fsModuleCache: true,
      fsModuleCachePath: resolve(rootDir, 'tmp/vitest-int-cache')
    }
  }
}));
