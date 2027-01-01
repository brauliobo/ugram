import {expect, test} from '../telegram';

test.use({
  launchOptions: {args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']}
});

test('pauses videos while a second tab is active, syncs live chats and app settings across tabs, and resumes on return', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', username: 'bobidle', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', username: 'carolidle', phone: '15550100003'});

  world.send(carol.id, {_: 'peerUser', user_id: alice.id}, {text: 'Carol note'});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {
    action: {_: 'messageActionConferenceCall', pFlags: {active: true}, call_id: '98765', other_participants: []}
  });
  const [invite] = world.history(alice.id, {_: 'peerUser', user_id: bob.id});
  world.files.media.sendGif(bob, alice, {caption: 'Looping GIF', width: 64, height: 64, duration: 60, frames: 60});

  await boot([alice]);
  await expect(page.locator('#chatlist-container .chatlist-chat', {hasText: 'Bob'})).toBeVisible();
  await expect(page.locator('#chatlist-container .chatlist-chat', {hasText: 'Carol'})).toBeVisible();

  await page.locator('#chatlist-container .chatlist-chat', {hasText: 'Bob'}).click();
  await expect(page.locator('.chat.active .chat-info .peer-title')).toContainText('Bob');

  const gifVideo = page.locator('.chat.active .bubble video.media-video').first();
  await expect(gifVideo).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/is-window-idle/);
  await expect.poll(() => gifVideo.evaluate((v) => !v.paused && v.readyState >= 2 && v.currentTime > 0)).toBe(true);
  expect(telegram.requestsOf('account.updateStatus').some((r) => r.params.pFlags?.offline === undefined && !r.params.offline)).toBe(true);

  const playingAt = await gifVideo.evaluate((v) => v.currentTime);
  const tabUrl = page.url();
  const statusCallsBeforeTab2 = telegram.requestsOf('account.updateStatus').length;

  // Open a second tab in the same browser context (shares SharedWorker, IndexedDB and localStorage)
  const tab2 = await page.context().newPage();
  tab2.on('pageerror', (error) => telegram.fail(error));
  await tab2.goto(tabUrl);
  await tab2.bringToFront();

  await expect(tab2.locator('#auth-flow-root')).toHaveCount(0);
  await expect(tab2.locator('#chatlist-container .chatlist-chat', {hasText: 'Bob'})).toBeVisible();
  await expect(tab2.locator('#chatlist-container .chatlist-chat', {hasText: 'Carol'})).toBeVisible();

  // Switch focus from Tab 1 to Tab 2 (headless Chromium does not always blur background pages on newPage/bringToFront)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await tab2.bringToFront();

  // Tab 1 becomes idle and pauses its inline video while retaining playback progress
  await expect(page.locator('html')).toHaveClass(/is-window-idle/);
  await expect.poll(() => gifVideo.evaluate((v) => v.paused)).toBe(true);
  const pausedAt = await gifVideo.evaluate((v) => v.currentTime);
  expect(pausedAt).toBeGreaterThanOrEqual(playingAt);

  // Incoming message and outgoing send from Tab 2 sync live to both tabs
  await tab2.locator('#chatlist-container .chatlist-chat', {hasText: 'Bob'}).click();
  await expect(tab2.locator('.chat.active .chat-info .peer-title')).toContainText('Bob');

  telegram.device(bob).send(alice, 'Arrival while tab 1 idle');
  await expect(tab2.locator('.chat.active .bubble .translatable-message', {hasText: 'Arrival while tab 1 idle'})).toBeVisible();
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Arrival while tab 1 idle'})).toBeVisible();

  const tab2Composer = tab2.locator('.chat.active .input-message-input[data-peer-id]');
  await tab2Composer.click();
  await tab2.keyboard.type('Reply from tab 2');
  await tab2.keyboard.press('Enter');
  await expect(tab2.locator('.chat.active .bubble.is-out .translatable-message', {hasText: 'Reply from tab 2'})).toBeVisible();
  await expect(page.locator('.chat.active .bubble.is-out .translatable-message', {hasText: 'Reply from tab 2'})).toBeVisible();
  await expect(page.locator('#chatlist-container .chatlist-chat', {hasText: 'Bob'})).toContainText('Reply from tab 2');

  // Toggling Dark Mode in Tab 2 propagates across tabs to Tab 1
  await expect(page.locator('html')).not.toHaveClass(/night/);
  await tab2.locator('#column-left .sidebar-tools-button').first().click();
  const menu = tab2.locator('.btn-menu.active');
  await expect(menu).toBeVisible();
  await menu.locator('.btn-menu-item', {hasText: 'More'}).hover();
  const darkModeItem = tab2.locator('.sidebar-tools-submenu .btn-menu-item', {hasText: /Dark Mode/});
  await expect(darkModeItem).toBeVisible();
  await darkModeItem.click();

  await expect(tab2.locator('html')).toHaveClass(/night/);
  await expect(page.locator('html')).toHaveClass(/night/);

  // Returning to Tab 1 wakes it up and resumes the paused GIF from its saved position
  await page.bringToFront();
  await page.mouse.move(10, 10);
  await expect(page.locator('html')).not.toHaveClass(/is-window-idle/);
  await expect.poll(() => gifVideo.evaluate((v, prev) => !v.paused && v.currentTime > prev, pausedAt)).toBe(true);

  const statusUpdatesSinceTab2 = telegram.requestsOf('account.updateStatus').slice(statusCallsBeforeTab2);
  expect(statusUpdatesSinceTab2.some((r) => Boolean(r.params.offline))).toBe(true);
  expect(statusUpdatesSinceTab2.some((r) => !r.params.offline)).toBe(true);

  await page.locator('.chat.active .anchor-join-conference').click();
  await expect(page.locator('.toast.is-visible')).toContainText('Unfortunately, you can\'t access this message');
  await expect(tab2.locator('.toast.is-visible')).toHaveCount(0);
  const attempts = telegram.requestsOf('phone.getGroupCallChainBlocks');
  expect(attempts[0].params.call).toEqual({_: 'inputGroupCallInviteMessage', msg_id: invite.id});
  expect(attempts.map(({error}) => error?.type)).toEqual(['GROUPCALL_INVALID']);
  await tab2.close();
});
