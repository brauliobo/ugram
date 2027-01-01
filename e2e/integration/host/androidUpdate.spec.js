import {appendFile, cp, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {writeAndroidAssets} from '../../../scripts/android-assets.mjs';
import {pagesBase} from '../../../src/ugram/androidUpdate.js';
import {expect, test as base} from '../telegram';

async function publish(dir, commit, builtAt) {
  const version = {commit, builtAt};
  await writeFile(join(dir, 'version.json'), JSON.stringify(version));
  await writeAndroidAssets(dir, version);
}

const test = base.extend({
  bundleDir: [async({bundleDir}, use) => {
    const dir = await mkdtemp(join(tmpdir(), 'android-update-'));
    try {
      await cp(bundleDir, dir, {recursive: true});
      const web = join(dir, 'web');
      for(const file of ['theme-hint.js', 'cold-snapshot.js', 'site.webmanifest', 'assets']) {
        await cp(join('public', file), join(web, file), {recursive: true, force: false});
      }
      await publish(web, '1111111', '2025-01-01T00:00:00Z');
      await use(dir);
    } finally {
      await rm(dir, {recursive: true});
    }
  }, {scope: 'worker'}]
});

test('Android Update keeps the last complete Pages build and the signed-in account', async({
  page, context, telegram, boot, bundle, request
}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.device(bob).send(alice, 'Meet at the library');
  const pages = join(bundle.bundleDir, 'pages');
  await cp(join(bundle.bundleDir, 'web'), pages, {recursive: true});
  const index = join(pages, 'index.html');
  const entry = await request.get(bundle.origin);
  const html = (await entry.text()).replace('<base href="/">', '').replaceAll('="/', '="./');
  const [, main] = html.match(/src="\.\/(main-[\w-]+\.js)"/);
  await writeFile(index, html);
  const script = join(pages, main);
  await appendFile(script, '\ndocument.documentElement.dataset.release = "second";');
  await publish(pages, '2222222', '2025-02-01T00:00:00Z');

  await page.addInitScript(versionUrl => {
    window.__playwrightFetchUrls = [versionUrl];
    window.__ugramAndroidBridge = {openExternal: () => {throw new Error('Opened external update');}};
  }, pagesBase + 'version.json');
  const requests = [];
  await context.route(pagesBase + '**', route => {
    const file = route.request().url().slice(pagesBase.length);
    requests.push(file);
    const headers = {'Access-Control-Allow-Origin': '*'};
    if(file === 'missing.js') return route.fulfill({status: 404, headers});
    return route.fulfill({path: join(pages, file), headers});
  });
  await boot([alice]);
  const row = page.locator('#folders-container .chatlist-chat', {hasText: 'Bob'});
  await expect(row).toContainText('Meet at the library');

  async function expectSecondBuild() {
    await expect(page.locator('html')).toHaveAttribute('data-release', 'second');
    await expect(page.getByTestId('ugram-cold-shell')).toHaveCount(0);
    await expect(row).toContainText('Meet at the library');
  }

  async function clickUpdate() {
    const update = page.locator('.btn-update:not(.is-hidden)');
    await expect(update).toBeVisible({timeout: 30000});
    const result = page.waitForResponse(response => response.url().endsWith('/__android_update'), {timeout: 15000});
    await update.click();
    const response = await result;
    expect(response.fromServiceWorker()).toBe(true);
    return response.status();
  }

  expect(await clickUpdate()).toBe(200);
  await expectSecondBuild();
  expect(requests).toContain(main);

  await writeFile(join(pages, 'missing.js'), 'export const version = 3;');
  await writeFile(script, 'document.documentElement.dataset.release = "third";');
  await publish(pages, '3333333', '2025-03-01T00:00:00Z');
  expect(await clickUpdate()).toBe(502);
  expect(requests).toContain('missing.js');
  expect(await page.evaluate(() => caches.keys())).not.toContain('app-build-android-3333333');
  const session = await context.newCDPSession(page);
  await session.send('ServiceWorker.enable');
  await session.send('ServiceWorker.stopAllWorkers');
  await session.detach();
  const reload = await page.reload();
  expect(reload.fromServiceWorker()).toBe(true);
  expect(await page.evaluate(async() => (await fetch('/version.json')).json())).toMatchObject({commit: '2222222'});
  await expectSecondBuild();
  await row.click();
  await expect(page.locator('.chat.active .bubble.is-in', {hasText: 'Meet at the library'})).toBeVisible();
  const cached = await page.evaluate(async() => {
    const keys = await Promise.all((await caches.keys()).map(async name => (await caches.open(name)).keys()));
    return keys.flat().map(request => new URL(request.url).pathname);
  });
  expect(cached.sort()).toEqual(['/', '/index.html', '/' + main]);
});
