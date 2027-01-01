import {expect, test} from '../telegram';

test('with a second tab on the same chat, plays sent-message sound only in the active tab and clears unread notifications', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = telegram.world.addUser({firstName: 'Carol', phone: '15550100003'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  telegram.world.send(carol.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello from Carol'});
  await boot([alice]);

  const startUrl = page.url();
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Hello Alice'})).toBeVisible();

  // Open Tab 2 onto the same chat (Tab 2 becomes the active tab while Tab 1 goes to background).
  const page2 = await page.context().newPage();
  await page2.goto(startUrl);
  await expect(page2.locator('body')).not.toHaveAttribute('data-ugram-cold-snapshot', '1');
  await expect(page2.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');
  await page2.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await expect(page2.locator('.chat.active .bubble .translatable-message', {hasText: 'Hello Alice'})).toBeVisible();

  // Switch focus from Tab 1 to Tab 2 (browser blurs background tab when switching tabs).
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page2.bringToFront();

  // Sending from active Tab 2 plays sent-message audio in Tab 2, not in background Tab 1.
  await page2.locator('.chat.active .input-message-input[data-peer-id]').fill('From Tab 2');
  await page2.locator('.chat.active [data-testid="chat-composer-send"][data-mode="send"]').click();
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'From Tab 2'})).toBeVisible();
  await expect(page2.locator('#audio-asset-player audio[name="message_sent"]')).toHaveCount(1);
  await expect(page.locator('#audio-asset-player audio[name="message_sent"]')).toHaveCount(0);

  // Incoming message from Bob while Tab 2 is viewing Bob's chat stays read across both tabs.
  await telegram.device(bob).send(alice, 'Ping while open');
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Ping while open'})).toBeVisible();
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'}).locator('.dialog-subtitle-badge.is-visible')).toHaveCount(0);

  // Switch Tab 2 to Carol's chat (Tab 1 stays blurred on Bob), then Bob sends -> unread count shows 1 on both tabs.
  await page2.locator('.chatlist-chat', {hasText: 'Carol'}).click();
  await expect(page2.locator('.chat.active .bubble .translatable-message', {hasText: 'Hello from Carol'})).toBeVisible();
  await telegram.device(bob).send(alice, 'Unread ping');
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Unread ping');
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'}).locator('.unread')).toHaveText('1');
  await expect(page2.locator('.chatlist-chat', {hasText: 'Bob'}).locator('.unread')).toHaveText('1');

  await page2.close();
});
