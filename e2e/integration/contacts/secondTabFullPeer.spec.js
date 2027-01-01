import {expect, test} from '../telegram';

test('second tab sees cached full-peer menu items (statistics, call, block) loaded in first tab', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const news = world.addChannel({title: 'News', creator: alice});
  news.statsDc = 2;
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  world.send(alice.id, news.peer, {text: 'Breaking'});

  let appUrl;
  page.on('request', (req) => {
    if(!appUrl && req.isNavigationRequest() && req.url().includes('telegramApi=')) {
      appUrl = req.url();
    }
  });

  await boot([alice]);

  await page.locator('.chatlist-chat', {hasText: 'News'}).click();
  await expect(page.locator('.chat.active .chat-info .peer-title')).toHaveText('News');
  await expect.poll(() => telegram.requestsOf('channels.getFullChannel').length).toBe(1);

  await page.locator('.chat.active .chat-utils > .btn-menu-toggle:last-child').click();
  await expect(page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Statistics'})).toBeVisible();
  await page.keyboard.press('Escape');

  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await expect(page.locator('.chat.active .chat-info .peer-title')).toHaveText('Bob');
  await expect.poll(() => telegram.requestsOf('users.getFullUser').filter((r) => r.params.id?.user_id === bob.id).length).toBe(1);

  await page.locator('.chat.active .chat-utils > .btn-menu-toggle:last-child').click();
  await expect(page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Video Call'})).toBeVisible();
  await expect(page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Block user'})).toBeVisible();
  await page.keyboard.press('Escape');

  const page2 = await page.context().newPage();
  page2.on('pageerror', (error) => telegram.fail(error));
  await page2.goto(appUrl);

  await page2.locator('.chatlist-chat', {hasText: 'News'}).click();
  await expect(page2.locator('.chat.active .chat-info .peer-title')).toHaveText('News');
  await page2.locator('.chat.active .chat-utils > .btn-menu-toggle:last-child').click();
  await expect(page2.locator('.btn-menu.active .btn-menu-item', {hasText: 'Statistics'})).toBeVisible();
  await page2.keyboard.press('Escape');

  await page2.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await expect(page2.locator('.chat.active .chat-info .peer-title')).toHaveText('Bob');
  await page2.locator('.chat.active .chat-utils > .btn-menu-toggle:last-child').click();
  await expect(page2.locator('.btn-menu.active .btn-menu-item', {hasText: 'Video Call'})).toBeVisible();
  await expect(page2.locator('.btn-menu.active .btn-menu-item', {hasText: 'Block user'})).toBeVisible();

  expect(telegram.requestsOf('channels.getFullChannel')).toHaveLength(1);
  expect(telegram.requestsOf('users.getFullUser').filter((r) => r.params.id?.user_id === bob.id)).toHaveLength(1);
  await page2.close();
});
