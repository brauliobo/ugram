import {createServer} from 'node:http';
import {existsSync, readFileSync, statSync} from 'node:fs';
import {extname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {test as base} from '@playwright/test';
import {serveWebSocket} from '../../src/tests/telegramApi/webSocketBridge.js';
import {installBrowserNotification} from '../../src/tests/fakes/notification.js';

export {expect} from '@playwright/test';

const PUBLIC_DIR = resolve('public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.tgs': 'application/octet-stream'
};

function resolveStaticFile(webDir, pathname) {
  if(pathname === '/__seed.mjs') {
    return join(webDir, '../seed/seed.mjs');
  }
  const rel = decodeURIComponent(pathname).replace(/^\/+/, '');
  if(rel) {
    const builtPath = join(webDir, rel);
    if(builtPath.startsWith(webDir + '/') && existsSync(builtPath) && statSync(builtPath).isFile()) {
      return builtPath;
    }
    const publicPath = join(PUBLIC_DIR, rel);
    if(publicPath.startsWith(PUBLIC_DIR + '/') && existsSync(publicPath) && statSync(publicPath).isFile()) {
      return publicPath;
    }
  }
  return extname(rel) ? undefined : join(webDir, 'index.html');
}

/** Relative URLs resolve from the root on nested routes (`/chats/:id`), as on the real servers. */
function readStaticFile(filePath) {
  const body = readFileSync(filePath);
  return extname(filePath) === '.html' ? body.toString().replace(/<head\b[^>]*>/i, '$&<base href="/">') : body;
}

async function serveBuiltApp(bundleDir) {
  const webDir = join(bundleDir, 'web');
  const httpServer = createServer((req, res) => {
    const {pathname} = new URL(req.url, 'http://127.0.0.1');
    const filePath = resolveStaticFile(webDir, pathname);
    if(!filePath) {
      res.writeHead(404).end();
      return;
    }
    const mime = MIME_TYPES[extname(filePath)] || 'application/octet-stream';
    res.writeHead(200, {'Content-Type': mime});
    res.end(readStaticFile(filePath));
  });
  await new Promise((resolveListen) => httpServer.listen(0, '127.0.0.1', resolveListen));
  const {port} = httpServer.address();
  return {
    origin: `http://localhost:${port}/`,
    close: () => new Promise((resolveClose) => httpServer.close(resolveClose))
  };
}

/** `telegram` is the mock server of the test; `boot` opens the real app against it. */
export const test = base.extend({
  bundleDir: [async({}, use) => {
    await use(process.env.UGRAM_PLAYWRIGHT_BUNDLE_DIR ||
      await (await import('./globalSetup.mjs')).ensurePlaywrightBundle());
  }, {scope: 'worker'}],

  bundle: [async({bundleDir}, use) => {
    const serverMod = await import(pathToFileURL(join(bundleDir, 'node/server.mjs')).href);
    const sessionsMod = await import(pathToFileURL(join(bundleDir, 'node/sessions.mjs')).href);
    const httpApp = await serveBuiltApp(bundleDir);
    await use({
      bundleDir,
      origin: httpApp.origin,
      TelegramServer: serverMod.TelegramServer,
      loggedInSession: sessionsMod.loggedInSession
    });
    await httpApp.close();
  }, {scope: 'worker'}],

  telegram: async({bundle}, use) => {
    const server = new bundle.TelegramServer();
    await use(server);
    server.assertClean();
  },

  boot: async({page, bundle, telegram}, use) => {
    const bridge = await serveWebSocket(telegram);
    const {origin} = bundle;
    await page.context().route((url) => url.protocol.startsWith('http') && !origin.startsWith(url.origin), (route) => {
      telegram.fail(new Error(`Network access in a test: ${route.request().url()}`));
      return route.abort();
    });
    page.on('pageerror', (error) => telegram.fail(error));
    await page.addInitScript(installBrowserNotification, 'granted');

    /** `accounts` are the users who already logged in on this device; without them the app starts logged out. */
    await use(async(accounts = []) => {
      if(accounts.length) {
        // A page of the app's origin which runs none of it.
        await page.goto(`${origin}site.webmanifest`);
        for(const [i, account] of accounts.entries()) {
          await page.evaluate(async(session) => {
            const {seedAccount} = await import('/__seed.mjs');
            await seedAccount(session);
          }, bundle.loggedInSession(telegram, account, i + 1));
        }
      }

      const url = `${origin}?telegramApi=${bridge.port}`;
      await page.goto(url);
      return url;
    });
    bridge.close();
  }
});
