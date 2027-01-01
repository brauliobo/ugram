import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {expect, test} from './telegram';

test('runs RTMP live stream in browser with ServiceWorker fetch and clean teardown', async({page, bundle, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const channel = world.addChannel({title: 'News Live', creator: alice, username: 'newslive', members: [bob]});
  world.send(alice.id, channel.peer, {text: 'Stream starting'});

  const {groupCallsOf} = await import(pathToFileURL(join(bundle.bundleDir, 'node/world/groupCalls.mjs')).href);

  const activeRtmpRequests = new Set();
  let resolveRtmpIdle;
  page.on('request', (req) => {
    if(req.url().includes('/rtmp/')) {
      activeRtmpRequests.add(req);
    }
  });
  const onRtmpDone = (req) => {
    if(!activeRtmpRequests.delete(req)) return;
    if(activeRtmpRequests.size === 0) {
      resolveRtmpIdle?.();
    }
  };
  page.on('requestfinished', onRtmpDone);
  page.on('requestfailed', onRtmpDone);

  await boot([alice]);

  await page.locator('.chatlist-chat', {hasText: 'News Live'}).click();
  await page.locator('.chat.active .chat-utils > .btn-menu-toggle:not(.hide)').first().click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Stream With...'}).click();

  const popup = page.getByTestId('rtmp-start-stream-popup');
  await expect(popup).toBeVisible();
  await expect(popup.getByTestId('rtmp-admin-stream-url')).toContainText('rtmps://dc2-1.rtmp.t.me/s/');
  await popup.locator('.rtmp-popup-button', {hasText: 'START STREAMING'}).click();

  const viewer = page.locator('.media-viewer-whole.live');
  await expect(viewer).toBeVisible();
  const panel = viewer.getByTestId('rtmp-admin-stream');
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('rtmp-admin-stream-url')).toContainText('rtmps://dc2-1.rtmp.t.me/s/');
  await expect(panel.getByTestId('rtmp-admin-stream-key')).toHaveText(/·+/);
  await panel.getByTestId('rtmp-admin-stream-show-key').click();
  await expect(panel.getByTestId('rtmp-admin-stream-key')).toContainText(`rtmp-key-${channel.id}-1`);

  // Real Chromium ServiceWorker handles /rtmp/ fetch and pulls channel + chunk data from TelegramServer.
  await telegram.request('phone.getGroupCallStreamChannels');
  await telegram.request('upload.getFile', (params) => params.location?._ === 'inputGroupCallStream');

  // Dropping the viewer participant makes upload.getFile return GROUPCALL_JOIN_MISSING until phone.joinGroupCall rejoins.
  const joinsBefore = telegram.requestsOf('phone.joinGroupCall').length;
  const filesBeforeDrop = new Set(telegram.requestsOf('upload.getFile'));
  groupCallsOf(telegram).dropViewer(channel.call, alice.id);
  await expect.poll(() => telegram.requestsOf('upload.getFile').some((req) => !filesBeforeDrop.has(req) && req.error?.type === 'GROUPCALL_JOIN_MISSING')).toBe(true);
  await expect.poll(() => telegram.requestsOf('phone.joinGroupCall').length).toBeGreaterThan(joinsBefore);
  await expect.poll(() => activeRtmpRequests.size).toBeGreaterThan(0);

  // Ending the stream discards the call and stops further RTMP chunk fetches in ServiceWorker.
  const rtmpIdle = new Promise((resolve) => {
    resolveRtmpIdle = resolve;
  });
  await viewer.locator('.right-controls .btn-menu-toggle').first().click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'End Live Stream'}).click();
  await Promise.all([
    telegram.request('phone.discardGroupCall'),
    rtmpIdle,
    expect(viewer).toHaveCount(0)
  ]);

  // Any already-in-flight upload.getFile on the download socket drains ahead of a normal-priority (0)
  // photo download; once that photo completes, verify no new RTMP chunk or channel fetches happen afterwards.
  const channelsAtEnd = telegram.requestsOf('phone.getGroupCallStreamChannels').length;
  world.files.media.sendPhoto(bob, channel, {caption: 'Broadcast ended', width: 160, height: 120});
  await telegram.request('upload.getFile', (params) => params.location?._ === 'inputPhotoFileLocation');
  await expect(page.locator('.chat.active .bubble', {hasText: 'Broadcast ended'}).locator('img.media-photo:not(.thumbnail)')).toBeVisible();

  const streamReqsAtEnd = telegram.requestsOf('upload.getFile').filter((req) => req.params.location?._ === 'inputGroupCallStream').length;
  world.send(bob.id, channel.peer, {text: 'Channel quiet'});
  await expect(page.locator('.chat.active .bubble', {hasText: 'Channel quiet'})).toBeVisible();
  expect(telegram.requestsOf('upload.getFile').filter((req) => req.params.location?._ === 'inputGroupCallStream').length).toBe(streamReqsAtEnd);
  expect(telegram.requestsOf('phone.getGroupCallStreamChannels').length).toBe(channelsAtEnd);
});

test('places live admin panel cleanly when opening animation ends before media loads', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const channel = world.addChannel({title: 'Fast Animation Live', creator: alice, username: 'fastlive', members: []});
  world.send(alice.id, channel.peer, {text: 'Fast open'});

  await boot([alice]);

  // Turn on Power Saving Mode so mover opening animation ends immediately (delay = 0) before load() creates the player.
  await page.locator('[data-navigation-id="settings"]').click();
  await page.getByTestId('settings-row-power-saving').click();
  await expect(page.getByTestId('power-saving-root')).toBeVisible();
  await page.getByTestId('power-saving-all').evaluate((input) => input.click());
  await expect(page.getByTestId('power-saving-all')).toBeChecked();
  await page.locator('[data-navigation-id="chats"]').click();

  await page.locator('.chatlist-chat', {hasText: 'Fast Animation Live'}).click();
  await page.locator('.chat.active .chat-utils > .btn-menu-toggle:not(.hide)').first().click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Stream With...'}).click();

  const popup = page.getByTestId('rtmp-start-stream-popup');
  await expect(popup).toBeVisible();
  await popup.locator('.rtmp-popup-button', {hasText: 'START STREAMING'}).click();

  const viewer = page.locator('.media-viewer-whole.live');
  await expect(viewer).toBeVisible();
  const panel = viewer.getByTestId('rtmp-admin-stream');
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('rtmp-admin-stream-url')).toContainText('rtmps://dc2-1.rtmp.t.me/s/');

  await viewer.locator('.right-controls .btn-menu-toggle').first().click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'End Live Stream'}).click();
  await telegram.request('phone.discardGroupCall');
  await expect(viewer).toHaveCount(0);
});
