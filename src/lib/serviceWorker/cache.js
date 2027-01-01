import bytesToHex from '@helpers/bytes/bytesToHex';
import {detectAppBasePath} from '@helpers/appRouter';
import {androidUpdatePath, isBuildAsset, isNewerBuild, pagesBase} from '@/ugram/androidUpdate';
import {androidBuildPrefix, appAssetCache} from '@lib/constants';
let manifest;

async function loadManifest() {
  const base = self.registration.scope;
  const response = await fetch(new URL('app-assets.json', base), {cache: 'no-store'});
  if(!response.ok) throw new Error('Missing app asset manifest');
  return new Set((await response.json()).map(path => new URL(path, base).href));
}

export async function requestCache({request}) {
  const cache = await caches.open(appAssetCache);
  const hit = await cache.match(request);
  if(hit) return hit;
  manifest ??= loadManifest().catch(error => {
    manifest = undefined;
    console.error(error);
    return new Set();
  });
  const response = await fetch(request);
  if(response.status === 200 && !response.redirected && (await manifest).has(request.url)) {
    await cache.put(request, response.clone()).catch(console.error);
  }
  return response;
}

const stateCache = androidBuildPrefix + 'active';
let activeBuild;
let updating = false;

async function fetchBuildFile(base, file) {
  const response = await fetch(new URL(file, base), {
    cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(30000)
  });
  if(response.status !== 200) throw new Error(`Unavailable build file: ${file}`);
  return response;
}

async function readActiveBuild() {
  const state = await caches.match(self.registration.scope, {cacheName: stateCache});
  if(!state) return;
  const build = await state.json();
  const local = await (await fetchBuildFile(self.registration.scope, 'version.json')).json();
  if(local.builtAt === build.bundledAt) return build;
}

async function cacheAsset(cache, file, assets, policy) {
  const response = await fetchBuildFile(pagesBase, file);
  const bytes = await response.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if(bytesToHex(digest) !== assets[file]) throw new Error(`Mismatched build file: ${file}`);

  const headers = new Headers({'Content-Type': response.headers.get('Content-Type'), 'Cache-Control': 'no-store'});
  let body = bytes;
  if(file === 'index.html') {
    const html = new TextDecoder().decode(bytes);
    const imports = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["'](?:\.\/)?([^"'?]+\.(?:m?js|css))(?=["'?])/gi)];
    if(!imports.some(([, path]) => path.endsWith('.css')) || !imports.some(([, path]) => path.endsWith('.js')) ||
      imports.some(([, path]) => !assets[path])) throw new Error('Incomplete entry document');
    body = html.replace('<head>', '<head><base href="' + self.registration.scope + '">');
    if(policy) headers.set('Content-Security-Policy', policy);
  }
  await cache.put(new URL(file, self.registration.scope), new Response(body, {headers}));
}

async function installBuild(commit) {
  const base = self.registration.scope;
  const [version, manifest, bundled, entry] = await Promise.all([
    fetchBuildFile(pagesBase, 'version.json').then(response => response.json()),
    fetchBuildFile(pagesBase, 'android-assets.json').then(response => response.json()),
    fetchBuildFile(base, 'android-assets.json').then(response => response.json()),
    fetchBuildFile(base, 'index.html')
  ]);
  const current = await (activeBuild ??= readActiveBuild());
  if(commit !== version.commit || manifest.commit !== commit || manifest.builtAt !== version.builtAt ||
    !isNewerBuild(current?.version ?? bundled, version)) throw new Error('Build version changed');

  const {assets} = manifest;
  const files = Object.keys(assets);
  if(!assets['index.html'] || !assets['theme-hint.js'] || !assets['cold-snapshot.js'] ||
    files.some(file => !isBuildAsset(file) || !/^[a-f0-9]{64}$/.test(assets[file]))) {
    throw new Error('Invalid build manifest');
  }
  const sources = Object.fromEntries(files.map(file => [
    file, file === 'index.html' || bundled.assets[file] !== assets[file] ? 'pages' : 'apk'
  ]));
  const name = androidBuildPrefix + commit;
  for(const key of await caches.keys()) {
    if(key.startsWith(androidBuildPrefix) && key !== stateCache && key !== current?.name) await caches.delete(key);
  }
  const cache = await caches.open(name);
  const policy = entry.headers.get('Content-Security-Policy');
  const queue = files.filter(file => sources[file] === 'pages').values();
  const controller = await caches.open(stateCache);
  try {
    const workers = Array.from({length: 6}, async() => {
      for(const file of queue) await cacheAsset(cache, file, assets, policy);
    });
    const results = await Promise.allSettled(workers);
    const failure = results.find(result => result.status === 'rejected');
    if(failure) throw failure.reason;
    const build = {name, version, sources, bundledAt: bundled.builtAt};
    await controller.put(base, Response.json(build));
    activeBuild = Promise.resolve(build);
  } catch(error) {
    await caches.delete(name);
    throw error;
  }
}

async function updateAndroid(request) {
  if(updating) return new Response(null, {status: 409});
  updating = true;
  try {
    await installBuild(await request.text());
    return new Response(null);
  } catch(error) {
    console.error(error);
    return new Response(null, {status: 502});
  } finally {
    updating = false;
  }
}

async function serveAndroid(request, path) {
  const build = await (activeBuild ??= readActiveBuild());
  if(!build) return fetch(request);
  if(path === 'version.json') return Response.json(build.version);
  if(build.sources[path] === 'apk') return fetch(request);
  if(build.sources[path] !== 'pages') return new Response(null, {status: 404});
  const hit = await caches.match(new URL(path, self.registration.scope), {cacheName: build.name});
  return hit ?? Response.error();
}

export function handleAndroidBuild(event) {
  const {request} = event;
  const base = self.registration.scope;
  if(!request.url.startsWith(base)) return false;
  const path = new URL(request.url).pathname.slice(new URL(base).pathname.length);
  if(request.method === 'POST' && path === androidUpdatePath) {
    event.respondWith(updateAndroid(request));
    return true;
  }
  if(request.method !== 'GET') return false;
  const entry = request.mode === 'navigate' && detectAppBasePath('/' + path) === '/';
  const file = entry ? 'index.html' : path.replaceAll('%20', ' ');
  if(file !== 'version.json' && !isBuildAsset(file)) return false;
  event.respondWith(serveAndroid(request, file));
  return true;
}
