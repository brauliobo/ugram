import {expect, test} from '../telegram';

test('reopens cached history offline and sends queued messages once in order after reload', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.device(bob).send(alice, 'Meet at the library');
  telegram.device(bob).send(alice, 'Bring a notebook');
  await boot([alice]);
  const row = page.locator('#folders-container .chatlist-chat', {hasText: 'Bob'});
  const history = page.locator('.chat.active .bubble.is-in', {hasText: 'Meet at the library'});
  const banner = page.getByTestId('ugram-offline-banner');
  const pending = page.getByTestId('ugram-outbox-pending-badge');
  await row.click();
  await expect(history).toBeVisible();
  await telegram.request('messages.readHistory');

  telegram.disconnect();
  await expect(banner).toBeVisible();
  const input = page.locator('.chat.active .input-message-input[data-peer-id]');
  const replies = ['On my way', 'At the door'];
  for(const text of replies) {
    await input.fill(text);
    await expect(input).toHaveText(text);
    await input.press('Enter');
    await expect(page.locator('.bubble.is-out.is-sending', {hasText: text})).toBeVisible();
    await expect(input).toBeEmpty();
  }
  await expect(pending).toBeVisible();
  await page.reload();
  await expect(banner).toBeVisible();
  await expect(pending).toBeVisible();
  await row.click();
  await expect(history).toBeVisible();
  await expect(page.locator('.bubble.is-out.is-sending .translatable-message')).toHaveText(replies);
  expect(telegram.requestsOf('messages.sendMessage')).toHaveLength(0);

  telegram.reconnect();
  await expect(banner).toBeHidden();
  await expect(pending).toBeHidden();
  await expect(page.locator('.bubble.is-out.is-sent .translatable-message')).toHaveText(replies);
  expect(telegram.requestsOf('messages.sendMessage').map(({params}) => params.message)).toEqual(replies);
});
