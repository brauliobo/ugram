import {expect, test} from '../telegram';

test('changes a setting, syncs to a second tab live, and keeps it after restarting both tabs', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  await boot([alice]);

  const startUrl = page.url();
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');

  // Open Tab 2 to Privacy & Security before changing a setting on Tab 1.
  const page2 = await page.context().newPage();
  await page2.goto(startUrl);
  await expect(page2.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');

  await page2.locator('.sidebar-tools-button').click();
  await page2.locator('.btn-menu.active .btn-menu-item', {hasText: 'Settings'}).click();
  await page2.locator('[data-testid="settings-row-privacy"]').click();
  await expect(page2.locator('[data-testid="ugram-ghost-hide-online"]')).not.toBeChecked();

  // Toggle Hide Online in Tab 1 -> Tab 2 updates live.
  await page.locator('.sidebar-tools-button').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Settings'}).click();
  await page.locator('[data-testid="settings-row-privacy"]').click();
  await page.locator('label.row', {has: page.locator('[data-testid="ugram-ghost-hide-online"]')}).click();
  await expect(page.locator('[data-testid="ugram-ghost-hide-online"]')).toBeChecked();
  await expect(page2.locator('[data-testid="ugram-ghost-hide-online"]')).toBeChecked();

  // Restart Tab 2 and Tab 1 -> persisted setting remains enabled on both.
  await page2.getByRole('navigation', {name: 'Main navigation'}).getByRole('button', {name: 'Chats'}).click();
  await page2.reload();
  await expect(page2.locator('body')).not.toHaveAttribute('data-ugram-cold-snapshot', '1');
  await expect(page2.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');
  await page2.locator('.sidebar-tools-button').click();
  await page2.locator('.btn-menu.active .btn-menu-item', {hasText: 'Settings'}).click();
  await page2.locator('[data-testid="settings-row-privacy"]').click();
  await expect(page2.locator('[data-testid="ugram-ghost-hide-online"]')).toBeChecked();

  await page2.close();

  await page.getByRole('navigation', {name: 'Main navigation'}).getByRole('button', {name: 'Chats'}).click();
  await page.reload();
  await expect(page.locator('body')).not.toHaveAttribute('data-ugram-cold-snapshot', '1');
  await page.locator('.sidebar-tools-button').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Settings'}).click();
  await page.locator('[data-testid="settings-row-privacy"]').click();
  await expect(page.locator('[data-testid="ugram-ghost-hide-online"]')).toBeChecked();
});
