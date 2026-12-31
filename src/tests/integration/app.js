import {TelegramServer} from '../telegramApi/server';
import {installTransport} from '../telegramApi/transport';
import {localLink} from '../telegramApi/localLink';
import {blockNetwork} from '../fakes/network';
import {installWorkers} from '../fakes/workers';
import {randomBytes} from 'node:crypto';
import {user, waiting} from './user';

/** What the app stored for an account that logged in earlier: its key and its own user. */
async function seedAccount(server, account, number) {
  // `AppStorage` waits for the app's passcode check, so this writes the store beneath it.
  const {default: IDBStorage} = await import('@lib/files/idb');
  const {getDatabaseState} = await import('@config/databases/state');
  await new IDBStorage(getDatabaseState(number), 'users').save(account.id, server.world.userView(account.id, account.id));
  const authKey = randomBytes(256).toString('hex');
  server.authorize(authKey, account);
  localStorage.setItem(`account${number}`, JSON.stringify({
    userId: account.id,
    dcId: 2,
    date: server.world.now,
    dc2_auth_key: authKey,
    dc2_server_salt: randomBytes(8).toString('hex')
  }));
}

/**
 * Loads the worker's code into its own module graph, so the UI and the managers share no
 * state and talk only through message ports, as they do across a `SharedWorker`.
 */
async function startWorker() {
  const {connectInProcessTab} = await import('@lib/mainWorker/index.worker');
  const {default: cryptoPort} = await import('@lib/crypto/cryptoMessagePort');
  await import('@lib/crypto/crypto.worker');
  vi.resetModules();
  installWorkers({
    'index.worker.js': connectInProcessTab,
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
  blockNetwork((error) => server.fail(error));
  installTransport(localLink(server));
  await Promise.all(accounts.map((account, i) => seedAccount(server, account, i + 1)));
  await startWorker();
  await import('@/index.js');
  document.dispatchEvent(new Event('DOMContentLoaded'));

  onTestFailed(() => {
    const asked = server.requests.map((request) => request.method + (request.error ? `!${request.error.type}` : ''));
    console.error(`Still waiting for: ${[...waiting].join(' | ') || 'a request'}\nRequests: ${asked.join(' ')}`);
  });
  onTestFinished(() => {
    IntersectionObserver.closePage();
    server.assertClean();
  });
  return {server, user: user(server)};
}
