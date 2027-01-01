import {randomLong} from '@helpers/random';
import bufferConcats from '@helpers/bytes/bufferConcats';
import bytesToHex from '@helpers/bytes/bytesToHex';
import cryptoWorker from '@lib/crypto/cryptoMessagePort';
import {check} from '@appManagers/secretChats/protocol';

export async function derive(publicValue, {a, p}) {
  return cryptoWorker.invokeCrypto('compute-dh-key', publicValue, a, p);
}

export async function identify(key) {
  const [short, long] = await Promise.all(['sha1', 'sha256'].map((method) => cryptoWorker.invokeCrypto(method, key)));
  return bytesToHex(bufferConcats(short.slice(0, 16), long.slice(0, 20)), '', true);
}

export function install(chat, {key, key_fingerprint}) {
  if(chat.key) chat.previous = {key: chat.key, key_fingerprint: chat.key_fingerprint};
  Object.assign(chat, {key, key_fingerprint, uses: 0, created: Date.now()});
  delete chat.exchange;
}

export async function rotate(manager, chat) {
  if(chat.exchange || (chat.uses < 100 && Date.now() - chat.created < 7 * 86400000)) return;
  const id = randomLong();
  const dh = await manager.appCallsManager.generateDh();
  chat.exchange = {id, a: dh.a, p: dh.p};
  await manager.service(chat, 'request', id, dh.g_a);
}

export async function negotiate(manager, chat, {action, args}) {
  const [id, value, fingerprint] = args;
  const current = chat.exchange;
  if(action === 'request') {
    if(current && BigInt(current.id) > BigInt(id)) return manager.service(chat, 'abort', id);
    if(current) await manager.service(chat, 'abort', current.id);
    const dh = await manager.appCallsManager.generateDh();
    const secret = await derive(value, dh);
    chat.exchange = {id, ...secret};
    return manager.service(chat, 'accept', id, dh.g_a, secret.key_fingerprint);
  }
  if(String(current?.id) !== String(id)) {
    if(action !== 'abort') await manager.service(chat, 'abort', id);
    return;
  }
  if(action === 'abort') {
    delete chat.exchange;
  } else if(action === 'accept') {
    check(current.a);
    const secret = await derive(value, current);
    if(secret.key_fingerprint !== String(fingerprint)) {
      delete chat.exchange;
      return manager.service(chat, 'abort', id);
    }
    await manager.service(chat, 'commit', id, fingerprint);
    install(chat, secret);
  } else {
    check(current.key && current.key_fingerprint === String(value));
    install(chat, current);
    await manager.service(chat, 'noop');
  }
}
