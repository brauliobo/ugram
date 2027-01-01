import {join} from 'node:path';
import {TelegramServer} from '../telegramApi/server';
import {localLink} from '../telegramApi/localLink';
import {loggedInSession} from '../telegramApi/sessions';
import {blockNetwork} from '../fakes/network';
import {staticFile} from '../fakes/publicFiles';
import {installWorkers} from '../fakes/workers';
import {user, waiting} from './user';

/**
 * Loads the worker's code into its own module graph, so the UI and the managers share no
 * state and talk only through message ports, as they do across a `SharedWorker`.
 */
async function startUnbundledWorker() {
  const {connectInProcessTab} = await import('@lib/mainWorker/index.worker');
  const {default: cryptoPort} = await import('@lib/crypto/cryptoMessagePort');
  await import('@lib/crypto/crypto.worker');
  const {handleLocalCacheWorkerMessage} = await import('@/ugram/storage/localCache.worker');
  vi.resetModules();
  return {connectInProcessTab, cryptoPort, handleLocalCacheWorkerMessage};
}

function wireWorkers({connectInProcessTab, cryptoPort, handleLocalCacheWorkerMessage}) {
  installWorkers({
    'index.worker.js': connectInProcessTab,
    'localCache.worker.js': (port) => {
      port.onmessage = async({data}) => port.postMessage(await handleLocalCacheWorkerMessage(data));
    },
    // What `crypto.worker` does on `connect`: it offers a second port for the MTProto worker.
    'crypto.worker.js': (port) => {
      const {port1, port2} = new MessageChannel();
      cryptoPort.attachPort(port);
      cryptoPort.attachPort(port1);
      cryptoPort.invokeVoid('port', undefined, port, [port2]);
    }
  });
}

/**
 * Starts the real app as `index.html` does, against `server`. `accounts` are the users who
 * already logged in on this device; without them the app starts logged out.
 */
export async function boot({server = new TelegramServer(), accounts = []} = {}) {
  blockNetwork((error) => server.fail(error), staticFile);
  const bundleDir = process.env.UGRAM_INT_BUNDLE_DIR;
  if(bundleDir) {
    const workerPath = join(bundleDir, 'worker/worker.mjs');
    const appPath = join(bundleDir, 'app/app.mjs');
    const workerMod = await import(/* @vite-ignore */ workerPath);
    workerMod.installTransport(localLink(server));
    await Promise.all(accounts.map((account, i) => workerMod.seedAccount(loggedInSession(server, account, i + 1))));
    wireWorkers(workerMod);
    await import(/* @vite-ignore */ appPath);
  } else {
    const {installTransport} = await import('../telegramApi/transport');
    const {seedAccount} = await import('../telegramApi/seed');
    installTransport(localLink(server));
    await Promise.all(accounts.map((account, i) => seedAccount(loggedInSession(server, account, i + 1))));
    wireWorkers(await startUnbundledWorker());
    await import('@/index.js');
  }
  document.dispatchEvent(new Event('DOMContentLoaded'));

  onTestFailed(() => {
    const asked = server.requests.map((request) => request.method + (request.error ? `!${request.error.type}` : ''));
    console.error(`Still waiting for: ${[...waiting].join(' | ') || 'a request'}\nRequests: ${asked.join(' ')}`);
  });
  onTestFinished(async() => {
    // The app imports parts of itself while it runs; the environment must outlive those loads.
    await vi.dynamicImportSettled();
    IntersectionObserver.closePage();
    server.assertClean();
  });
  return {server, user: user(server)};
}
