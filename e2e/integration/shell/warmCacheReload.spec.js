import {expect, test} from '../telegram';

test('reload with a warm cache paints cached chats without an empty flash, then reconciles fresh state', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  const news = world.addChannel({title: 'News Desk', creator: bob, members: [alice], username: 'newsdesk'});

  const burst = Array.from({length: 12}, (_, index) => 'Cached note ' + (index + 1) + '.');
  const date = world.now;
  for(const text of burst) {
    world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text, date});
  }
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Cached greeting from Bob'});
  world.send(carol.id, {_: 'peerUser', user_id: alice.id}, {text: 'Cached note from Carol'});
  world.send(bob.id, news.peer, {text: 'Cached channel post'});

  await boot([alice]);
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toBeVisible();
  await expect(page.locator('.chatlist-chat', {hasText: 'Carol'})).toBeVisible();

  // Open Bob so his history is also cached locally
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Cached greeting from Bob'})).toBeVisible();

  const cachedNotes = page.locator('.chat.active .bubble .translatable-message', {hasText: 'Cached note '});
  await expect(cachedNotes).toContainText(burst);

  // Wait for the cold-start snapshot to be captured in localStorage before reload
  await expect.poll(() => page.evaluate(() => Boolean(localStorage.getItem('ugram_cold_snapshot_v3_acc1')))).toBe(true);

  // Add new server messages while the client is away and hold network sync across reload
  telegram.disconnect();
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Fresh update after reload'});
  world.send(bob.id, news.peer, {text: 'Fresh channel post'});
  telegram.online = true;

  const holdDiff = telegram.hold('updates.getDifference');
  const holdDialogs = telegram.hold('messages.getDialogs');
  const holdAppConfig = telegram.hold('help.getAppConfig');

  await page.addInitScript(() => {
    const trace = window.__s01BootTrace = {
      sawColdShellWithChats: false,
      sawEmptyFlash: false,
      sawLiveChatsBeforeRelease: false
    };
    const inspect = () => {
      if(!document.body) return;
      const cold = document.getElementById('ugram-cold-shell');
      const coldChats = cold ? cold.querySelectorAll('.chatlist-chat, .ugram-cold-row').length : 0;
      const livePage = document.getElementById('page-chats');
      const liveVisible = livePage && getComputedStyle(livePage).display !== 'none';
      const liveChats = document.querySelectorAll('#chatlist-container .chatlist-chat').length;
      if(cold && coldChats > 0) {
        trace.sawColdShellWithChats = true;
      }
      if(!cold && !liveChats && liveVisible) {
        trace.sawEmptyFlash = true;
      }
      if(liveChats > 0) {
        trace.sawLiveChatsBeforeRelease = true;
      }
    };
    document.addEventListener('DOMContentLoaded', () => {
      inspect();
      const observer = new MutationObserver(inspect);
      observer.observe(document.documentElement, {subtree: true, childList: true, attributes: true});
    });
  });

  await page.reload({waitUntil: 'domcontentloaded'});

  // Before network responses arrive, cached chats are visible and no empty flash occurs
  await expect.poll(async() => {
    return page.evaluate(() => {
      const cold = document.getElementById('ugram-cold-shell');
      const liveChats = document.querySelectorAll('#chatlist-container .chatlist-chat');
      const text = (cold?.textContent || '') + ' ' + [...liveChats].map((el) => el.textContent).join(' ');
      return text.includes('Bob') && text.includes('Carol');
    });
  }).toBe(true);

  const traceDuringHold = await page.evaluate(() => window.__s01BootTrace);
  expect(traceDuringHold.sawColdShellWithChats || traceDuringHold.sawLiveChatsBeforeRelease).toBe(true);
  expect(traceDuringHold.sawEmptyFlash).toBe(false);
  await expect(page.locator('#auth-flow-root')).toHaveCount(0);

  // Release network sync and verify fresh state reconciles cleanly
  holdAppConfig.release();
  holdDialogs.release();
  holdDiff.release();

  await expect(page.locator('#ugram-cold-shell')).toHaveCount(0);
  await expect(page.locator('#chatlist-container .chatlist-chat', {hasText: 'Bob'})).toContainText('Fresh update after reload');

  world.publish(alice.id, {_: 'updateChannelTooLong', pFlags: {}, channel_id: news.id, pts: news.pts});
  await expect(page.locator('#chatlist-container .chatlist-chat', {hasText: 'News Desk'})).toContainText('Fresh channel post');

  await page.locator('#chatlist-container .chatlist-chat', {hasText: 'Bob'}).click();
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Fresh update after reload'})).toBeVisible();

  await expect(cachedNotes).toContainText(burst);
  await page.locator('#chatlist-container .chatlist-chat', {hasText: 'News Desk'}).click();
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Fresh channel post'})).toBeVisible();
  expect(telegram.requestsOf('updates.getDifference').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('help.getAppConfig').length).toBeGreaterThan(0);

  // Live update arrives while signed in
  telegram.device(bob).send(alice, 'Live push after warm reload');
  await expect(page.locator('#chatlist-container .chatlist-chat', {hasText: 'Bob'})).toContainText('Live push after warm reload');

  // Enable Passcode Lock and verify reload does not preload cached chats into the cold snapshot
  await page.getByRole('navigation', {name: 'Main navigation'}).getByRole('button', {name: 'Settings'}).click();
  await page.getByRole('button', {name: /Privacy and Security/}).click();
  await page.getByRole('button', {name: /Passcode Lock/}).click();
  await page.getByTestId('passcode-lock-turn-on').click();
  await page.getByTestId('passcode-enter-input').first().fill('1234');
  await page.getByRole('button', {name: 'Next'}).click();
  await expect(page.getByRole('button', {name: 'Set passcode'})).toBeVisible();
  await page.getByTestId('passcode-enter-input').last().fill('1234');
  await page.getByRole('button', {name: 'Set passcode'}).click();
  await expect(page.getByTestId('passcode-lock-enabled')).toBeVisible();
  await expect.poll(() => page.evaluate(() => ({
    hint: JSON.parse(localStorage.getItem('ugram_theme_hint') || '{}'),
    snap: localStorage.getItem('ugram_cold_snapshot_v3_acc1')
  }))).toEqual({
    hint: expect.objectContaining({passcodeEnabled: true}),
    snap: null
  });

  await page.reload({waitUntil: 'domcontentloaded'});
  await expect(page.getByTestId('passcode-lock-screen')).toBeVisible();
  const lockedTrace = await page.evaluate(() => window.__s01BootTrace);
  expect(lockedTrace.sawColdShellWithChats).toBe(false);
  await expect(page.locator('#ugram-cold-shell')).toHaveCount(0);

  await page.getByTestId('passcode-lock-input').fill('1234');
  await page.getByTestId('passcode-lock-submit').click();
  await expect(page.getByTestId('passcode-lock-screen')).toHaveCount(0);
  await expect(page.locator('#chatlist-container .chatlist-chat', {hasText: 'Bob'})).toBeVisible();

  // Revoked session error logs back out cleanly
  telegram.disconnect();
  telegram.failNext('updates.getDifference', 'AUTH_KEY_UNREGISTERED');
  telegram.reconnect();
  await expect(page.locator('#auth-flow-root')).toBeVisible();
});
