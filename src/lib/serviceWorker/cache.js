import {appAssetCache} from '@lib/constants';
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
