import {expect, test} from './telegram';

test('starts logged out on the login screen', async({page, telegram, boot}) => {
  await boot();

  await expect(page.locator('#auth-flow-root')).toBeVisible();
  await page.getByRole('button', {name: /phone number/i}).click();
  await expect(page.locator('[data-testid=auth-phone-input]')).toBeVisible();
  await page.screenshot({path: '/tmp/ugram-int/login.png'});
  expect(telegram.requestsOf('help.getCountriesList').length).toBeGreaterThan(0);
});

test('starts logged in on the chat list', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  await boot([alice]);

  const chat = page.locator('.chatlist-chat', {hasText: 'Bob'});
  await expect(chat).toContainText('Hello Alice');
  await chat.click();
  await expect(page.locator('.bubble .translatable-message', {hasText: 'Hello Alice'})).toBeVisible();
  await page.screenshot({path: '/tmp/ugram-int/chat.png'});
});
