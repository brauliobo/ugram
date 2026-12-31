import {test as base} from '@playwright/test';
import {createServer} from 'vite';
import {serveWebSocket} from '../../src/tests/telegramApi/webSocketBridge.js';

export {expect} from '@playwright/test';

/** `telegram` is the mock server of the test; `boot` opens the real app against it. */
export const test = base.extend({
  vite: [async({}, use) => {
    // Outside `development` the config starts no language watcher, which rewrites sources.
    Object.assign(process.env, {NODE_ENV: 'integration', TWEB_PREVIEW: '1'});
    const vite = await createServer({configFile: 'vite.integration.config.mjs', server: {port: 0, hmr: false}});
    await vite.listen();
    await use(vite);
    await vite.close();
  }, {scope: 'worker', timeout: 120_000}],

  telegram: async({vite}, use) => {
    const {TelegramServer} = await vite.ssrLoadModule('/src/tests/telegramApi/server.js');
    const server = new TelegramServer();
    await use(server);
    server.assertClean();
  },

  boot: async({page, vite, telegram}, use) => {
    const bridge = await serveWebSocket(telegram);
    const origin = vite.resolvedUrls.local[0];
    await page.context().route((url) => url.protocol.startsWith('http') && !origin.startsWith(url.origin), (route) => {
      telegram.fail(new Error(`Network access in a test: ${route.request().url()}`));
      return route.abort();
    });
    page.on('pageerror', (error) => telegram.fail(error));

    /** `accounts` are the users who already logged in on this device; without them the app starts logged out. */
    await use(async(accounts = []) => {
      if(accounts.length) {
        const {loggedInSession} = await vite.ssrLoadModule('/src/tests/telegramApi/sessions.js');
        // A page of the app's origin which runs none of it.
        await page.goto(`${origin}site.webmanifest`);
        for(const [i, account] of accounts.entries()) {
          await page.evaluate(async(session) => {
            const {seedAccount} = await import('/src/tests/telegramApi/seed.js');
            await seedAccount(session);
          }, loggedInSession(telegram, account, i + 1));
        }
      }

      await page.goto(`${origin}?telegramApi=${bridge.port}`);
    });
    bridge.close();
  }
});
