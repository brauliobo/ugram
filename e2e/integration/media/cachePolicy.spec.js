import {expect, test} from '../telegram';

test('chat media survives reload, evicts by access and age, and only build assets enter CacheStorage', async({page, telegram, boot, bundle}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice'});
  const bob = world.addUser({firstName: 'Bob'});
  const carol = world.addUser({firstName: 'Carol'});
  const dave = world.addUser({firstName: 'Dave'});
  const send = (from, minBytes) => world.files.media.sendPhoto(from, alice, {
    thumb: false, stripped: false, caption: from.first_name, minBytes
  }).message.media.photo;
  const first = send(bob, 64000);
  const second = send(carol, 96000);
  const third = send(dave, 84000);
  for(const peer of [bob, carol, dave]) {
    world.send(peer.id, {_: 'peerUser', user_id: alice.id}, {text: 'Latest message'});
  }
  const size = photo => photo.sizes.at(-1).size;
  const downloads = photo => telegram.requestsOf('upload.getFile')
    .filter(r => String(r.params.location.id) === photo.id && Number(r.params.offset) === 0).length;
  const stats = () => page.evaluate(() => window.__ugram.dispatch('storage.stats'));
  const open = async name => {
    await page.locator('.chatlist-chat', {hasText: name}).click();
    const photo = page.locator('.chat.active .bubble', {hasText: name}).locator('img.media-photo:not(.thumbnail)');
    await expect(photo).toBeVisible();
    await expect.poll(() => photo.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  };

  await page.goto(bundle.origin + 'site.webmanifest');
  await page.evaluate(async() => {
    for(const name of ['cachedFiles', 'cachedAssets', 'obsolete']) {
      await (await caches.open(name)).put('/old.jpg', new Response('old'));
    }
  });
  const url = await boot([alice]);
  await open('Bob');
  await expect.poll(async() => (await stats()).collectedSizeByTypes.images).toBe(size(first));
  await open('Carol');
  await expect.poll(async() => (await stats()).collectedSizeByTypes.images).toBe(size(first) + size(second));
  expect(downloads(first)).toBe(1);
  await page.goto(url);
  await open('Bob');
  expect(downloads(first)).toBe(1);

  const urls = await page.evaluate(async() => {
    const files = await (await fetch('/app-assets.json')).json();
    const allowed = new Set(files.map(file => new URL(file, location.origin).href));
    await fetch('/' + files.find(file => file.endsWith('.css')));
    const names = await caches.keys();
    const requests = await (await caches.open('app-build')).keys();
    return {names, count: requests.length, unknown: requests.filter(r => !allowed.has(r.url)).map(r => r.url)};
  });
  expect(urls.names).toEqual(['app-build']);
  expect(urls.count).toBeGreaterThan(0);
  expect(urls.unknown).toEqual([]);

  const remaining = await page.evaluate(cacheSize => window.__ugram.dispatch('storage.configure', {cacheSize}), size(second));
  expect(remaining.collectedSizeByTypes.images).toBe(size(first));
  await open('Dave');
  await expect.poll(async() => (await stats()).collectedSizeByTypes.images).toBe(size(third));
  expect(downloads(third)).toBe(1);
  await page.clock.setFixedTime(new Date(Date.now() + 8 * 86400000));
  const expired = await page.evaluate(() => window.__ugram.dispatch('storage.evict'));
  expect(expired.totalSize).toBe(0);
});
