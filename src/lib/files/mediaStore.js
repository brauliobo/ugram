import {mediaPath, placeMedia} from '@lib/files/mediaPath';
import {androidBuildPrefix, appAssetCache, cachedFilesStorageName, cachedVideoChunksStorageNames, oneWeekInSeconds} from '@lib/constants';

export const OUTBOX = 'outboxFiles';
export const defaultLimit = 1024 ** 3;
let database;
let settings = {};
let remote;
let upgrade;

export function routeMediaStore(invoke) {
  remote = invoke;
}

function openDatabase() {
  return database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('media_cache', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('entries', {keyPath: 'key'}).createIndex('lru', ['time', 'sequence']);
      db.createObjectStore('bodies');
      db.createObjectStore('state');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function result(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function categoryOf(name, type, kind) {
  if(kind === 'voice' || kind === 'round' || (!kind && type === 'audio/ogg')) return 'voice';
  if(kind === 'sticker' || kind === 'gif' || ['image/gif', 'application/x-tgsticker'].includes(type)) return 'stickers';
  if(kind === 'audio' || type.startsWith('audio/')) return 'music';
  if(type.startsWith('video/') || cachedVideoChunksStorageNames.includes(name)) return 'videos';
  if(type.startsWith('image/')) return 'images';
  return name === cachedFilesStorageName ? 'files' : 'other';
}

export function mediaHost() {
  return globalThis.electronHelpers?.mediaCache || globalThis.__ugramMediaCache && androidMedia;
}

let androidConnection;
async function androidMedia(action, file, body) {
  const bridge = globalThis.__ugramMediaCache;
  androidConnection ??= new Promise(resolve => {
    bridge.onmessage = event => resolve(JSON.parse(event.data));
    bridge.postMessage('connect');
  });
  const {token, path} = await androidConnection;
  if(action === 'info') return {path};
  if(action === 'legacy') {
    body = JSON.stringify(file);
    file = '';
  }
  const response = await fetch('/__media/' + action + '/' + encodeURIComponent(file || ''), {
    method: 'POST', headers: {'X-Media-Token': token}, body, cache: 'no-store'
  });
  if(response.status === 409) return false;
  if(response.status === 404 && action === 'read') return;
  if(!response.ok) throw new Error('Media storage error ' + response.status);
  if(action === 'read') return response.arrayBuffer();
  if(action === 'list' || action === 'write') return response.json();
}

function rules() {
  return {limit: settings.cacheSize || defaultLimit, age: (settings.cacheTTL ?? oneWeekInSeconds) * 1000};
}

function emptyUsage() {
  return {totalSize: 0, sequence: 0, streamSize: 0, collectedSizeByTypes: {}};
}

function accountFor(usage, item, direction) {
  const name = item.key[0];
  if(name === OUTBOX) return;
  const delta = direction * item.size;
  usage.totalSize += delta;
  if(cachedVideoChunksStorageNames.includes(name)) usage.streamSize += delta;
  const sizes = usage.collectedSizeByTypes;
  sizes[item.category] = (sizes[item.category] || 0) + delta;
}

async function operate({action, name, names, entry, data, category, account}) {
  const db = await openDatabase();
  const host = mediaHost();
  const key = host && account ? [name, account, entry] : [name, entry];
  const outbox = name === OUTBOX;
  const {limit, age} = rules();
  const now = Date.now();
  if(action === 'stats') {
    const state = db.transaction('state').objectStore('state');
    const usage = await result(state.get('usage')) || emptyUsage();
    return {...usage, limit, age};
  }
  let file;
  let group;
  if(action === 'put') {
    const type = data.headers['content-type'] || '';
    group = categoryOf(name, type, data.kind);
    if(host && account && data.original !== undefined && data.status === 200 && data.bytes.byteLength) {
      const path = mediaPath(account, group, type, data.original);
      file = await placeMedia(path, candidate => host('write', candidate, data.bytes));
    }
  }

  const tx = db.transaction(['entries', 'bodies', 'state'], 'readwrite');
  const done = new Promise(resolve => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => resolve(tx.error);
  });
  const entries = tx.objectStore('entries');
  const bodies = tx.objectStore('bodies');
  const state = tx.objectStore('state');
  const totals = await result(state.get('usage')) || emptyUsage();
  const removed = [];
  const legacy = [];
  const remove = item => {
    entries.delete(item.key);
    if(item.file?.id) removed.push(item.file.id);
    else if(item.file) legacy.push(item.file);
    else bodies.delete(item.key);
    accountFor(totals, item, -1);
  };
  let value;
  let read;
  if(name && entry !== undefined) {
    const item = await result(entries.get(key));
    const expired = item && !outbox && age && item.time <= now - age;
    if(item && (action === 'put' || action === 'delete' || expired || typeof item.file === 'string')) {
      remove(item);
      value = action === 'delete';
    } else if(item) {
      entries.put({...item, time: now, sequence: ++totals.sequence});
      value = {headers: item.headers, status: item.status, statusText: item.statusText};
      if(item.file?.id) read = item.file.id;
      else if(action === 'has') value = true;
      else value.bytes = await result(bodies.get(key));
    }
    if(action === 'put') {
      const {bytes, headers, status, statusText} = data;
      const size = bytes.byteLength;
      const next = {key, headers, status, statusText, size, category: group, file, time: now, sequence: ++totals.sequence};
      entries.put(next);
      if(!file) bodies.put(bytes, key);
      accountFor(totals, next, 1);
    }
  }
  if(action === 'clear' || action === 'reconcile') {
    const files = action === 'reconcile' ? new Map(data.map(file => [file.id, file])) : undefined;
    const request = entries.openCursor();
    for(let cursor = await result(request); cursor; cursor = await result(request)) {
      const item = cursor.value;
      if(files) {
        if(item.file) {
          const current = files.get(item.file.id);
          if(!current) remove(item);
          else if(current.path !== item.file.path) cursor.update({...item, file: {id: current.id, path: current.path}});
        }
      } else if(item.key[0] !== OUTBOX && (!names || names.includes(item.key[0])) &&
        (!category || item.category === category)) {
        remove(item);
      }
      cursor.continue();
    }
  }
  const over = () => limit > 0 && totals.totalSize > limit;
  if(action === 'evict' || (action === 'put' && over())) {
    const request = entries.index('lru').openCursor();
    for(let cursor = await result(request); cursor; cursor = await result(request)) {
      const item = cursor.value;
      if(!over() && (!age || item.time > now - age)) break;
      if(item.key[0] !== OUTBOX) remove(item);
      cursor.continue();
    }
  }
  state.put(totals, 'usage');
  const error = await done;
  if(error) {
    if(file) await host('delete', file.id);
    throw error;
  }
  if(host && (action === 'reconcile' || legacy.length)) await host('legacy', legacy);
  for(let offset = 0; offset < removed.length; offset += 16) {
    await Promise.all(removed.slice(offset, offset + 16).map(id => host('delete', id)));
  }
  if(read) {
    value.bytes = await host('read', read);
    if(!value.bytes) {
      await operate({action: 'delete', name, entry, account});
      return;
    }
  }
  return action === 'has' ? !!value : value;
}

export function mediaStore(request) {
  if(remote) return remote(request);
  if(request.name === OUTBOX) return upgradeMediaStorage().then(() => operate(request));
  if(mediaHost()) return navigator.locks.request('media_cache', () => operate(request));
  return operate(request);
}

async function reconcile(host, progress) {
  const files = await host('list');
  const pending = files.filter(file => file.move);
  let done = 0;
  progress?.(done, pending.length);
  for(const file of pending) {
    const moved = await placeMedia(file.path, path => host('move', {id: file.id, path}));
    if(moved) file.path = moved.path;
    progress?.(++done, pending.length);
  }
  await operate({action: 'reconcile', data: files});
}

export async function changeMediaFolder(progress) {
  const host = mediaHost();
  const selection = await host('pick');
  if(!selection) return;
  await navigator.locks.request('media_cache', async() => {
    await host('select', selection);
    await reconcile(host, progress);
  });
}

export async function startMediaStore(source) {
  settings = source;
  const host = mediaHost();
  if(host) await navigator.locks.request('media_cache', () => reconcile(host));
  await mediaStore({action: 'evict'});
}

export function upgradeMediaStorage() {
  return upgrade ??= migrateCaches();
}

async function migrateCaches() {
  if(!globalThis.caches) return;
  for(const name of await caches.keys()) {
    if(name === appAssetCache || name.startsWith(androidBuildPrefix)) continue;
    if(name === OUTBOX || name === OUTBOX + '_test') {
      const cache = await caches.open(name);
      for(const request of await cache.keys()) {
        const response = await cache.match(request);
        const entry = new URL(request.url).pathname.slice(1);
        const data = {headers: Object.fromEntries(response.headers), bytes: await response.arrayBuffer()};
        await operate({action: 'put', name: OUTBOX, entry, data});
      }
    }
    await caches.delete(name);
  }
}
