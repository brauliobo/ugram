import {existsSync} from 'node:fs';
import {mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile, symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {expect, test as telegramTest} from '../e2e/integration/telegram';
import {launchElectron} from './launch';

const test = telegramTest.extend({
  control: [false, {option: true}],
  desktop: async({bundle, control}, use) => {
    const profile = await mkdtemp(join(tmpdir(), 'desktop-'));
    const metadata = join(profile, 'control.json');
    const env = {
      ...process.env,
      HOME:                       profile,
      XDG_CONFIG_HOME:            profile,
      UGRAM_E2E:                  '1',
      UGRAM_DEV_CONTROL:          control ? '1' : '0',
      UGRAM_ELECTRON_DEV_CONTROL: '0',
      UGRAM_DEV_CONTROL_METADATA: metadata,
      ELECTRON_DEV_SERVER_URL:    bundle.origin + 'site.webmanifest'
    };
    delete env.ELECTRON_RUN_AS_NODE;
    const desktop = {profile, metadata};
    async function start() {
      desktop.app = await launchElectron({args: ['.', '--user-data-dir=' + join(profile, 'ugram')], env});
      const context = desktop.app.context();
      const findPage = (path) => context.pages().find((page) => new URL(page.url()).pathname === path);
      await expect.poll(() => context.pages().map((page) => new URL(page.url()).pathname))
        .toEqual(expect.arrayContaining(['/shell.html', '/site.webmanifest']));
      desktop.shell = findPage('/shell.html');
      desktop.page = findPage('/site.webmanifest');
    }
    desktop.restart = async() => {
      await desktop.app.close();
      await start();
    };
    try {
      await start();
      await use(desktop);
    } finally {
      await desktop.app?.close();
      await rm(profile, {recursive: true, force: true});
    }
  },

  page: async({desktop}, use) => use(desktop.page)
});

async function startChat(telegram, boot) {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  return {alice, bob, url: await boot([alice])};
}

test('only approved quick shares reach the selected Telegram chat once', async({desktop, page, telegram, boot}) => {
  const {bob} = await startChat(telegram, boot);
  const row = page.locator('.chatlist-chat', {hasText: 'Bob'});
  await expect(row).toContainText('Hello Alice');
  for(const view of [desktop.shell, page]) {
    expect(await view.evaluate(() => ({
      node:     typeof window.require,
      ipc:      typeof window.ipcRenderer,
      embedded: window.electronHelpers.multimodal.isEmbeddedTelegramView,
      custom:   window.electronHelpers.windowControls.isCustomWindow
    }))).toEqual({
      node:     'undefined',
      ipc:      'undefined',
      embedded: view === page,
      custom:   view === desktop.shell && process.platform !== 'darwin'
    });
  }

  const {shell} = desktop;
  await shell.evaluate((peerId) => window.electronHelpers.automation.saveRule({
    name:    'Send reports',
    enabled: true,
    trigger: {type: 'manual.bridge'},
    filters: {domains: ['example.com'], keywordExcludes: ['private']},
    actions: [{type: 'telegram.send', peerId, template: '{{title}} {{url}}'}]
  }), bob.id);
  const share = (title, url = 'https://example.com/report') =>
    shell.evaluate(async(event) => (await window.electronHelpers.automation.triggerManual(event)).runs, {title, url});

  await shell.locator('#ugram-bridge-toggle-btn').click();
  const master = shell.locator('[data-automation-action="master-toggle"]');
  const card = shell.locator('[data-rule-id]', {hasText: 'Send reports'});
  const toggle = card.locator('[data-rule-toggle]');
  await expect(card).toBeVisible();
  await master.click();
  await expect(master).toContainText('Automations Paused');
  expect(await share('Report')).toEqual([]);
  await master.click();
  await expect(master).toContainText('Automations ON');
  await toggle.click();
  await expect(card).toHaveClass(/is-disabled/);
  expect(await share('Report')).toEqual([]);
  await toggle.click();
  await expect(card).not.toHaveClass(/is-disabled/);
  expect(await share('Private report')).toEqual([]);
  expect(await share('Report', 'https://example.org/report')).toEqual([]);
  expect(telegram.requestsOf('messages.sendMessage')).toHaveLength(0);
  const runs = await share('Report');
  expect(runs).toMatchObject([{status: 'succeeded'}]);
  await expect(card).toContainText('1 / 1 ok');
  await shell.getByRole('button', {name: 'Close Drawer'}).click();
  await row.click();
  await expect(page.locator('.bubble.is-out.is-sent')).toContainText('Report https://example.com/report');
  expect(await share('Report')).toEqual([]);
  expect(telegram.requestsOf('messages.sendMessage').map(({params}) => params.peer.user_id)).toEqual([bob.id]);
});

test('keeps both copies of a download and remembers desktop preferences after restart', async({desktop, page, telegram, boot}) => {
  const {alice, bob, url} = await startChat(telegram, boot);
  expect((await telegram.request('messages.getDialogs')).userId).toBe(alice.id);
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');
  const dir = join(desktop.profile, 'downloads');
  await mkdir(dir);
  const saved = await page.evaluate(async(folder) => {
    const {downloads} = window.electronHelpers;
    await downloads.setDownloadsDir(folder);
    const names = [];
    for(const byte of [1, 2]) {
      const file = await downloads.saveToDownloads({fileName: 'report.txt', data: new Uint8Array([byte])});
      names.push(file.fileName);
    }
    return names;
  }, dir);
  expect(saved).toEqual(['report.txt', 'report (1).txt']);
  expect(await Promise.all(saved.map(async(name) => [...await readFile(join(dir, name))]))).toEqual([[1], [2]]);
  await desktop.shell.evaluate(async() => {
    const {proxy, spellcheck, desktopPrefs} = window.electronHelpers;
    await proxy.saveProxy({type: 'socks5', host: 'proxy.example.com', port: 1080});
    await spellcheck.setEnabled(false);
    await desktopPrefs.set({closeToTray: false});
  });
  expect((await stat(join(desktop.profile, 'ugram', 'ugram-proxy-prefs.json'))).mode & 0o777).toBe(0o600);
  expect(existsSync(desktop.metadata)).toBe(false);
  await page.evaluate(async() => {
    const worker = await navigator.serviceWorker.ready;
    await navigator.serviceWorker.register(worker.active.scriptURL, {type: 'module', scope: '/stale/'});
  });
  const hasStaleWorker = () => desktop.page.evaluate(async() =>
    (await navigator.serviceWorker.getRegistrations()).some((registration) => registration.scope.endsWith('/stale/'))
  );
  expect(await hasStaleWorker()).toBe(true);
  await desktop.restart();
  expect(await hasStaleWorker()).toBe(false);
  telegram.clearRequests();
  await desktop.page.goto(url);
  const chat = desktop.page.locator('.chatlist-chat', {hasText: 'Bob'});
  await expect(chat).toContainText('Hello Alice');
  const navigation = desktop.page.getByRole('navigation', {name: 'Main navigation'});
  await navigation.getByRole('button', {name: 'Settings'}).click();
  await desktop.page.getByTestId('settings-row-active-sessions').click();
  await expect(desktop.page.getByTestId('active-sessions-current-section')).toContainText('Telegram Web');
  expect((await telegram.request('account.getAuthorizations')).userId).toBe(alice.id);
  await navigation.getByRole('button', {name: 'Chats'}).click();
  telegram.device(bob).send(alice, 'Welcome back');
  await expect(chat).toContainText('Welcome back');
  await chat.click();
  await expect(desktop.page.locator('.bubble .translatable-message', {hasText: 'Hello Alice'})).toBeVisible();
  const prefs = await desktop.shell.evaluate(async() => {
    const {proxy, spellcheck, desktopPrefs, downloads} = window.electronHelpers;
    return {
      proxy:       await proxy.getState(),
      spellcheck:  await spellcheck.getState(),
      closeToTray: (await desktopPrefs.get()).closeToTray,
      downloads:   await downloads.getDownloadsDir()
    };
  });
  expect(prefs).toMatchObject({
    proxy:       {enabled: false, proxies: [{host: 'proxy.example.com', port: 1080}]},
    spellcheck:  {enabled: false},
    closeToTray: false,
    downloads:   {downloadsDir: dir}
  });
});

test.describe('developer control', () => {
  test.use({control: true});

  test('requires authorization for window state', async({desktop}) => {
    await expect.poll(() => existsSync(desktop.metadata)).toBe(true);
    expect((await stat(desktop.metadata)).mode & 0o777).toBe(0o600);
    const {host, port, path, token} = JSON.parse(await readFile(desktop.metadata, 'utf8'));
    expect(host).toBe('127.0.0.1');
    const windowState = (headers) => fetch(`http://${host}:${port}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({id: 1, method: 'window.getState'})
    });
    expect((await windowState({})).status).toBe(401);
    expect((await windowState({Authorization: 'Bearer invalid'})).status).toBe(401);
    const response = await windowState({Authorization: `Bearer ${token}`});
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({id: 1, result: {visible: true}});
  });
});

test('chat list menu opens the chat in a new tab and in a new window', async({desktop, page, telegram, boot}) => {
  const {bob} = await startChat(telegram, boot);
  const context = desktop.app.context();
  const row = page.locator('.chatlist-chat', {hasText: 'Bob'});
  await expect(row).toContainText('Hello Alice');
  const openFromMenu = async(text) => {
    await row.click({button: 'right'});
    const item = page.locator('.btn-menu.active .btn-menu-item', {hasText: text});
    await expect(item).toBeVisible();
    const opened = context.waitForEvent('page');
    await item.click();
    const child = await opened;
    await child.waitForLoadState('domcontentloaded');
    return child;
  };

  const tab = await openFromMenu('Open in new tab');
  await expect.poll(() => new URL(tab.url()).hash).toContain('p=' + bob.id);
  await expect(tab.locator('.bubble .translatable-message', {hasText: 'Hello Alice'})).toBeVisible();

  const popout = await openFromMenu('Open in New Window');
  expect(new URL(popout.url()).searchParams.get('ugramPopout')).toBe('chat');
  await expect(popout.locator('.bubble .translatable-message', {hasText: 'Hello Alice'})).toBeVisible();
});

test('managed media keeps readable names, moves safely and evicts by access', async({desktop, page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const photo = world.files.media.sendPhoto(bob, alice, {minBytes: 64000, thumb: false, caption: 'Local photo'});
  const bytes = world.files.media.photos.get(photo.message.media.photo.id).bytesByType.get('x');
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  const doc = world.files.media.sendDocument(carol, alice, {
    fileName: 'report.zip', mimeType: 'application/zip', minBytes: 160000
  });
  const archive = world.files.media.documents.get(doc.message.media.document.id).bytes;
  const folder = join(desktop.profile, 'Ugram');
  const photos = join(folder, '1', 'Photos');
  const files = join(folder, '1', 'Files');
  const openPhoto = async() => {
    await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
    await expect(page.locator('.bubble img.media-photo:not(.thumbnail)')).toBeVisible();
  };
  const url = await boot([alice]);
  await openPhoto();
  const stats = () => page.evaluate(() => window.__ugram.dispatch('storage.stats'));
  await expect.poll(async() => (await stats()).totalSize).toBe(bytes.length);
  const info = await stats();
  expect(info.path).toBe(folder);
  expect(info.partitions.map(p => p.mode)).toEqual(['x', 'whatsapp', 'reddit']);
  await desktop.app.evaluate(({session}) => session.fromPartition('persist:ugram-x').cookies.set({
    url: 'https://example.com', name: 'session', value: 'active'
  }));
  await page.evaluate(() => window.electronHelpers.mediaCache('clearPartition', 'x'));
  const cookies = await desktop.app.evaluate(({session}) =>
    session.fromPartition('persist:ugram-x').cookies.get({name: 'session'}));
  expect(cookies).toHaveLength(1);
  const [file] = await readdir(photos);
  expect(file).toMatch(/^photo_.*\.jpg$/);
  expect(await readFile(join(photos, file))).toEqual(Buffer.from(bytes));
  await page.locator('.chatlist-chat', {hasText: 'Carol'}).click();
  await page.locator('.bubble .document', {hasText: 'report.zip'}).click({button: 'right'});
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: /Download/}).click();
  await expect.poll(async() => (await stats()).totalSize).toBe(bytes.length + archive.length);
  expect(await readFile(join(files, 'report.zip'))).toEqual(Buffer.from(archive));
  const downloads = () => telegram.requestsOf('upload.getFile')
    .filter(r => String(r.params.location.id) === photo.message.media.photo.id).length;
  await page.goto(url);
  await openPhoto();
  expect(downloads()).toBe(1);
  await rm(join(photos, file));
  await page.goto(url);
  await openPhoto();
  await expect.poll(downloads).toBe(2);
  await expect.poll(async() => (await stats()).totalSize).toBe(bytes.length + archive.length);

  const destination = join(desktop.profile, 'Media');
  const target = join(destination, '1', 'Files');
  await mkdir(target, {recursive: true});
  await writeFile(join(target, 'report.zip'), 'personal');
  await writeFile(join(files, 'notes.txt'), 'keep');
  await desktop.app.evaluate(({dialog}, folder) => {
    dialog.showOpenDialog = async() => ({canceled: false, filePaths: [folder]});
  }, destination);
  await page.getByRole('navigation', {name: 'Main navigation'}).getByRole('button', {name: 'Settings'}).click();
  await page.getByTestId('settings-row-data').click();
  await page.getByTestId('storage-change-folder').click();
  await expect(page.getByTestId('data-storage-storage-quota')).toContainText(destination);
  expect(await readdir(files)).toEqual(['notes.txt']);
  expect(await readdir(photos)).toEqual([]);
  expect(await readFile(join(target, 'report (1).zip'))).toEqual(Buffer.from(archive));
  const moved = join(destination, '1', 'Photos');
  const [name] = await readdir(moved);
  expect(await readFile(join(moved, name))).toEqual(Buffer.from(bytes));
  await page.evaluate(cacheSize => window.__ugram.dispatch('storage.configure', {cacheSize}), archive.length);
  expect(await readdir(target)).toEqual(['report.zip']);
  expect(await readdir(moved)).toEqual([name]);
  await rm(join(moved, name));
  await writeFile(join(moved, name), 'replacement');
  await page.evaluate(() => window.__ugram.dispatch('storage.clear'));
  expect(await readFile(join(moved, name), 'utf8')).toBe('replacement');
  expect(await readFile(join(target, 'report.zip'), 'utf8')).toBe('personal');
  await symlink(files, join(destination, '2'));
  for(const path of ['2/Files/escape.txt', '../Files/escape.txt']) {
    await expect(page.evaluate(path => window.electronHelpers.mediaCache('write', path, new ArrayBuffer(1)), path))
      .rejects.toThrow();
  }
  expect(await readdir(files)).toEqual(['notes.txt']);
  await desktop.restart();
  await desktop.page.goto(url);
  await expect.poll(() => desktop.page.evaluate(async() =>
    (await window.__ugram?.dispatch('storage.stats'))?.path)).toBe(destination);
});
