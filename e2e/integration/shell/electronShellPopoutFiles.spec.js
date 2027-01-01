import {expect, test} from '../telegram';
import {installElectronHostFake} from '../../../src/tests/fakes/electronHost';

test('renders platform window controls, pops out chat and media views, and saves files through Electron host with expired ref retry', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', username: 'bobelectron', phone: '15550100002'});

  const photoSent = world.files.media.sendPhoto(bob, alice, {
    width: 1200,
    height: 900,
    thumbWidth: 640,
    thumbHeight: 480,
    minBytes: 80_000,
    caption: 'Release screenshot'
  });
  const videoSent = world.files.media.sendVideo(bob, alice, {
    width: 64,
    height: 64,
    duration: 2,
    frames: 2,
    fileName: 'release-demo.mp4',
    caption: 'Demo clip'
  });

  await page.addInitScript(installElectronHostFake, {platform: 'linux'});
  await page.setViewportSize({width: 1280, height: 800});
  await boot([alice]);

  await expect(page.locator('#ugram-multimodal-bar')).toBeVisible();
  const controls = page.locator('#ugram-multimodal-window-controls-slot #ugram-window-controls');
  await expect(controls).toBeVisible();
  await expect(controls).toHaveAttribute('data-ugram-window-platform', 'linux');
  await expect(page.locator('html')).toHaveClass(/is-ugram-electron-custom-shell/);

  const actionOrder = await controls.locator('[data-ugram-window-action]').evaluateAll((buttons) =>
    buttons.map((b) => b.getAttribute('data-ugram-window-action'))
  );
  expect(actionOrder).toEqual(['minimize', 'maximize', 'close']);

  await controls.locator('[data-ugram-window-action="minimize"]').click();
  await controls.locator('[data-ugram-window-action="maximize"]').click();
  await controls.locator('[data-ugram-window-action="close"]').click();
  await page.locator('#ugram-multimodal-bar .ugram-multimodal-drag-spacer').dblclick();

  expect(await page.evaluate(() => window.__electronHostLog.windowActions)).toEqual([
    'minimize',
    'toggleMaximize',
    'close',
    'toggleMaximize'
  ]);

  // Dialog context menu exposes "Open in New Window" under Electron popout capability
  const bobRow = page.locator(`#chatlist-container .chatlist-chat[data-peer-id="${bob.id}"]`);
  await expect(bobRow).toBeVisible();
  await bobRow.click({button: 'right'});
  const ctxMenu = page.locator('.btn-menu.active');
  await expect(ctxMenu).toBeVisible();
  const popoutItem = ctxMenu.locator('.btn-menu-item', {hasText: 'Open in New Window'});
  await expect(popoutItem).toBeVisible();
  await popoutItem.click();

  await expect.poll(() => page.evaluate(() => window.__electronHostLog.popouts)).toEqual([
    expect.objectContaining({kind: 'chat', peerId: String(bob.id)})
  ]);

  // Open Bob's chat, open video in Media Viewer, expire photo ref and step back to exercise FILE_REFERENCE_EXPIRED recovery
  await bobRow.click();
  const photoBubble = page.locator('.chat.active .bubble', {hasText: 'Release screenshot'});
  const videoBubble = page.locator('.chat.active .bubble', {hasText: 'Demo clip'});
  await expect(photoBubble.locator('img.media-photo:not(.thumbnail)')).toBeVisible();
  await expect(photoBubble.locator('.preloader-container')).toHaveCount(0);
  await expect(videoBubble.locator('.preloader-container')).toHaveCount(0);
  await expect.poll(() => telegram.requestsOf('upload.getFile').length).toBeGreaterThan(0);

  await videoBubble.locator('video.media-video').first().click();
  const viewer = page.locator('.media-viewer-whole.active');
  await expect(viewer).toBeVisible();

  await expect(viewer.locator('.media-viewer-movers video')).toHaveJSProperty('videoWidth', 64);
  await telegram.request('messages.search', ({filter}) => filter._ === 'inputMessagesFilterPhotoVideo');
  world.files.expire(photoSent.message);
  await viewer.locator('.media-viewer-switcher-left').click();
  await expect(viewer.locator('.media-viewer-caption')).toContainText('Release screenshot');

  const viewerImg = viewer.locator('.media-viewer-movers img').last();
  await expect.poll(() => viewerImg.evaluate((el) => el.complete && el.naturalWidth)).toBe(1200);

  expect(telegram.requestsOf('upload.getFile').some(({error}) => error?.type === 'FILE_REFERENCE_EXPIRED')).toBe(true);
  expect(telegram.requestsOf('messages.getMessages')).not.toHaveLength(0);

  // Trigger native Save As from MediaViewer context menu -> writes full image bytes via Electron host
  await viewerImg.click({button: 'right'});
  const viewerMenu = page.locator('.btn-menu.active');
  await expect(viewerMenu).toBeVisible();
  await viewerMenu.locator('.btn-menu-item', {hasText: 'Save As'}).click();

  await expect.poll(() => page.evaluate(() => window.__electronHostLog.savedFiles.length)).toBeGreaterThan(0);
  const savedFiles = await page.evaluate(() => window.__electronHostLog.savedFiles);
  expect(savedFiles[0]).toMatchObject({
    kind: 'saveFileAs',
    mimeType: 'image/jpeg'
  });
  expect(savedFiles[0].size).toBeGreaterThanOrEqual(80_000);

  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  await photoBubble.locator('img.media-photo:not(.thumbnail)').click({button: 'right'});
  const reveal = ctxMenu.locator('.btn-menu-item', {hasText: 'Show in Folder'});
  await expect(reveal).toBeVisible();
  await reveal.click();
  await expect.poll(() => page.evaluate(() => window.__electronHostLog.openedFiles)).toEqual([
    {action: 'showInFolder', filePath: savedFiles[0].filePath}
  ]);

  // Opening chat popout URL hides sidebars/folders and shows the chat full-bleed
  const currentUrl = new URL(page.url());
  const chatPopoutUrl = new URL(currentUrl.href);
  chatPopoutUrl.searchParams.set('ugramPopout', 'chat');
  chatPopoutUrl.searchParams.set('peerId', String(bob.id));
  chatPopoutUrl.hash = `#${bob.id}`;

  const popoutChatPage = await page.context().newPage();
  await popoutChatPage.addInitScript(installElectronHostFake, {platform: 'linux'});
  popoutChatPage.on('pageerror', (error) => telegram.fail(error));
  await popoutChatPage.goto(chatPopoutUrl.toString());
  await expect(popoutChatPage.locator('#ugram-cold-shell')).toHaveCount(0);
  await expect(popoutChatPage.locator('html')).toHaveClass(/is-ugram-popout-chat/);
  await expect(popoutChatPage.locator('#page-chats #column-left')).toBeHidden();
  await expect(popoutChatPage.locator('.chat.active .chat-info .peer-title')).toContainText('Bob');
  await expect(popoutChatPage.locator('.chat.active .bubble', {hasText: 'Demo clip'})).toBeVisible();
  await popoutChatPage.close();

  // Opening media popout URL applies popout media layout class
  const mediaPopoutUrl = new URL(currentUrl.href);
  mediaPopoutUrl.searchParams.set('ugramPopout', 'media');
  mediaPopoutUrl.searchParams.set('peerId', String(bob.id));
  mediaPopoutUrl.searchParams.set('mid', String(videoSent.message.id));
  mediaPopoutUrl.hash = `#${bob.id}`;

  const popoutMediaPage = await page.context().newPage();
  await popoutMediaPage.addInitScript(installElectronHostFake, {platform: 'linux'});
  popoutMediaPage.on('pageerror', (error) => telegram.fail(error));
  await popoutMediaPage.goto(mediaPopoutUrl.toString());
  await expect(popoutMediaPage.locator('html')).toHaveClass(/is-ugram-popout-media/);
  await popoutMediaPage.close();
});

test('hides custom window controls and applies macOS inset in darwin Electron mode', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});

  await page.addInitScript(installElectronHostFake, {platform: 'darwin', isCustomWindow: false});
  await page.setViewportSize({width: 1280, height: 800});
  await boot([alice]);

  await expect(page.locator('#ugram-multimodal-bar')).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/is-ugram-multimodal-darwin/);
  await expect(page.locator('html')).not.toHaveClass(/is-ugram-electron-custom-shell/);
  await expect(page.locator('#ugram-window-controls')).toBeHidden();
});
