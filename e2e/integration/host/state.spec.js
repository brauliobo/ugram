import {expect, test} from '../telegram';

const hideOnline = '[data-testid="ugram-ghost-hide-online"]';

async function choosePrivacy(page) {
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Settings'}).click();
  await page.locator('[data-testid="settings-row-privacy"]').click();
}

async function openPrivacy(page) {
  await expect(page.locator('body')).not.toHaveAttribute('data-ugram-cold-snapshot', '1');
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');
  await page.locator('.sidebar-tools-button').click();
  await choosePrivacy(page);
}

async function restartFromChats(page) {
  const entry = Promise.withResolvers();
  await page.route('**/main-*.js', async(route) => {
    await entry.promise;
    await route.continue();
  }, {times: 1});
  await page.evaluate(() => {
    window.addEventListener('click', () => navigation.reload(), {once: true});
  });
  await page.getByRole('navigation', {name: 'Main navigation'}).getByRole('button', {name: 'Chats'}).click();
  const snapshot = page.getByTestId('ugram-cold-shell');
  await expect(snapshot.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');
  await snapshot.locator('.sidebar-tools-button').click();
  entry.resolve();
  await expect(snapshot).toBeHidden();
  await choosePrivacy(page);
  await expect(page.locator(hideOnline)).toBeChecked();
}

test('changes a setting, syncs to a second tab live, and keeps it after restarting both tabs', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  await boot([alice]);
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');

  const page2 = await page.context().newPage();
  await page2.goto(page.url());
  await openPrivacy(page2);
  await expect(page2.locator(hideOnline)).not.toBeChecked();

  await openPrivacy(page);
  await page.locator('label.row', {has: page.locator(hideOnline)}).click();
  await expect(page.locator(hideOnline)).toBeChecked();
  await expect(page2.locator(hideOnline)).toBeChecked();

  await restartFromChats(page2);
  await page2.close();
  await restartFromChats(page);
});
