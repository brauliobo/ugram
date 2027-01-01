import {expect, test} from '../telegram';

test('stays signed in after a page reload and keeps auth cards contained on phones', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});

  await page.setViewportSize({width: 360, height: 640});
  await boot();

  await page.getByRole('button', {name: /phone number/i}).click();
  await page.locator('[data-testid=auth-phone-input]').fill('+1 555 010 0001');
  await page.locator('[data-testid=auth-submit]').click();

  await page.evaluate(() => {
    document.documentElement.dir = 'rtl';
  });
  const codeInput = page.locator('[data-testid=auth-code-input]');
  await expect(codeInput).toHaveAttribute('dir', 'ltr');
  const cardBox = await page.locator('[data-testid=auth-code-card]').boundingBox();
  expect(cardBox.x).toBeGreaterThanOrEqual(0);
  expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(360);
  await page.evaluate(() => {
    document.documentElement.dir = 'ltr';
  });

  await codeInput.fill('12345');

  const chat = page.locator('.chatlist-chat', {hasText: 'Bob'});
  await expect(chat).toContainText('Hello Alice');
  await expect(page.locator('#auth-flow-root')).toHaveCount(0);

  await page.reload();

  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');
  await expect(page.locator('#auth-flow-root')).toHaveCount(0);
});
