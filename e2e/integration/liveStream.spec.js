import {expect, test} from './telegram';

test('runs RTMP live stream in browser with ServiceWorker fetch and clean teardown', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const channel = world.addChannel({title: 'News Live', creator: alice, username: 'newslive', members: [bob]});
  world.send(alice.id, channel.peer, {text: 'Stream starting'});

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

  // If the next chunk returns GROUPCALL_JOIN_MISSING, ServiceWorker tears down and the controller rejoins cleanly.
  const joinsBefore = telegram.requestsOf('phone.joinGroupCall').length;
  telegram.failNext('upload.getFile', 'GROUPCALL_JOIN_MISSING');
  await expect.poll(() => telegram.requestsOf('phone.joinGroupCall').length).toBeGreaterThan(joinsBefore);

  // Ending the stream discards the call and stops further RTMP chunk fetches in ServiceWorker.
  await viewer.locator('.right-controls .btn-menu-toggle').first().click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'End Live Stream'}).click();
  await telegram.request('phone.discardGroupCall');
  await expect(viewer).toHaveCount(0);

  const countAtEnd = telegram.requestsOf('upload.getFile').length;
  world.send(bob.id, channel.peer, {text: 'Broadcast ended'});
  await expect(page.locator('.chat.active .bubble', {hasText: 'Broadcast ended'})).toBeVisible();
  expect(telegram.requestsOf('upload.getFile').length).toBe(countAtEnd);
});
