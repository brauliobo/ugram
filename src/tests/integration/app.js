import {TelegramServer} from '../telegramApi/server';
import {localLink} from '../telegramApi/localLink';
import {loggedInSession} from '../telegramApi/sessions';
import {blockNetwork} from '../fakes/network';
import {staticFile} from '../fakes/publicFiles';
import {installWorkers} from '../fakes/workers';
import {closePage, onClosePage, settleDynamicImports} from './browser';
import {user, waiting} from './user';

function wireWorkers({connectInProcessTab, cryptoPort, lottiePort, handleLocalCacheWorkerMessage, attachEncryptWorkerPort}) {
  installWorkers({
    'index.worker.js': connectInProcessTab,
    'localCache.worker.js': (port) => {
      port.onmessage = async({data}) => port.postMessage(await handleLocalCacheWorkerMessage(data));
    },
    'encryptWorker.js': (port) => attachEncryptWorkerPort(port),
    // What `crypto.worker` does on `connect`: it offers a second port for the MTProto worker.
    'crypto.worker.js': (port) => {
      const {port1, port2} = new MessageChannel();
      cryptoPort.attachPort(port);
      cryptoPort.attachPort(port1);
      cryptoPort.invokeVoid('port', undefined, port, [port2]);
    },
    'tlottie.worker.js': (port) => {
      const {port1, port2} = new MessageChannel();
      lottiePort.attachPort(port);
      lottiePort.attachPort(port1);
      lottiePort.invokeVoid('port', undefined, port, [port2]);
    }
  });
}

/**
 * Starts the real app as `index.html` does, against `server`. `accounts` are the users who
 * already logged in on this device; without them the app starts logged out.
 */
export async function boot({server = new TelegramServer(), accounts = [], dataCenter, provider} = {}) {
  waiting.clear();
  if(!process.env.UGRAM_INT_BUNDLE_DIR) {
    throw new Error('UGRAM_INT_BUNDLE_DIR is not set; run integration tests via vitest.integration.config.mjs');
  }
  blockNetwork((error) => server.fail(error), staticFile);
  if(dataCenter) {
    history.replaceState(null, '', '?noMultipleTransports=1');
    globalThis.WebSocket = self.WebSocket = dataCenter.WebSocket;
    onClosePage(() => dataCenter.WebSocket.unload());
  }
  const workerMod = await import('@ugram-int-bundle/worker');
  if(dataCenter) workerMod.rsaKeysManager.publisKeysHex = [dataCenter.publicKey];
  else workerMod.installTransport(localLink(server));
  await Promise.all(accounts.map((account, i) => workerMod.seedAccount(loggedInSession(server, account, i + 1))));
  wireWorkers(workerMod);
  const {startPage} = await import('@ugram-int-bundle/app');
  await startPage(provider);
  document.dispatchEvent(new Event('DOMContentLoaded'));

  let waitingAtClose = [];
  onClosePage(() => {
    waitingAtClose = [...waiting];
  });
  onTestFailed(() => {
    const pending = waiting.size ? [...waiting] : waitingAtClose;
    const asked = server.requests.map((request) => request.method + (request.error ? `!${request.error.type}` : ''));
    console.error(`Still waiting for: ${pending.join(' | ') || 'a request'}\nRequests: ${asked.join(' ')}`);
  });
  onTestFinished(async() => {
    // The app imports parts of itself while it runs; the environment must outlive those loads.
    await settleDynamicImports();
    await vi.dynamicImportSettled();
    closePage();
    server.assertClean();
  });
  return {server, user: user(server)};
}
