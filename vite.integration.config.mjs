import {realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {defineConfig, mergeConfig} from 'vite';
import config from './vite.config.mjs';

const WORKER = '/src/lib/mainWorker/index.worker.js';

/**
 * The app as the dev server serves it, with the MTProto worker's network replaced by the
 * mock Telegram server. Only the integration tests start it; it cannot build.
 */
export default mergeConfig(config, defineConfig({
  // Ignored by git, and per checkout: `node_modules` may be shared between them.
  cacheDir: 'tmp/vite-integration',
  // The config picks Vue's runtime by `NODE_ENV=development`, which the tests avoid; see `e2e/integration/telegram.js`.
  resolve: {alias: [{find: /^vue$/, replacement: resolve('node_modules/vue/dist/vue.runtime-with-vapor.esm-browser.js')}]},
  server: {fs: {allow: ['.', realpathSync('node_modules')]}, forwardConsole: false},
  plugins: [{
    name: 'mock-telegram-api',
    apply: 'serve',
    transform: (code, id) => id.split('?')[0].endsWith(WORKER) ? `${code}\nimport '/src/tests/telegramApi/browser/install.js';\n` : null
  }]
}));
