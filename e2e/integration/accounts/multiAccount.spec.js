import {expect, test} from '../telegram';
import {twoStepPassword} from '../../../src/tests/telegramApi/world/srp';

async function seeRealChat(page, name, text) {
  await expect(page.locator('#ugram-cold-shell')).toHaveCount(0);
  await expect(page.locator('body > #page-chats')).not.toHaveClass(/main-screen-enter/);
  await expect(page.locator('.chatlist-chat', {hasText: name})).toContainText(text);
}

async function openMenu(page) {
  await expect(page.locator('#ugram-cold-shell')).toHaveCount(0);
  await expect(page.locator('body > #page-chats')).not.toHaveClass(/main-screen-enter/);
  await page.locator('.sidebar-tools-button').click();
}

async function clickAddAccount(page) {
  await openMenu(page);
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Add Account'}).click();
}

test('returns to the previous account from the back button on every login step', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const office = telegram.world.addUser({firstName: 'Office', phone: '15550100002'});
  office.password = twoStepPassword('correct horse', {hint: 'four horses'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100003'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});

  await boot([alice]);
  await seeRealChat(page, 'Bob', 'Hello Alice');

  // 1. Back button on QR step
  await clickAddAccount(page);
  await expect(page).toHaveURL(/[?&]account=2\b/);
  await expect(page.locator('[data-testid=auth-sign-qr-card]')).toBeVisible();
  await page.locator('[data-testid=auth-back-button]').click();
  await expect(page).not.toHaveURL(/[?&]account=/);
  await seeRealChat(page, 'Bob', 'Hello Alice');

  // 2. Back button on phone sign-in step
  await clickAddAccount(page);
  await expect(page).toHaveURL(/[?&]account=2\b/);
  await expect(page.locator('[data-testid=auth-sign-qr-card]')).toBeVisible();
  await page.locator('[data-testid=auth-qr-cancel]').click();
  await expect(page.locator('[data-testid=auth-sign-in]')).toBeVisible();
  await page.locator('[data-testid=auth-back-button]').click();
  await expect(page).not.toHaveURL(/[?&]account=/);
  await seeRealChat(page, 'Bob', 'Hello Alice');

  // 3. Back button on code step
  await clickAddAccount(page);
  await expect(page).toHaveURL(/[?&]account=2\b/);
  await expect(page.locator('[data-testid=auth-sign-in]')).toBeVisible();
  await page.locator('[data-testid=auth-phone-input]').fill('+1 555 010 0002');
  await page.locator('[data-testid=auth-submit]').click();
  await expect(page.locator('[data-testid=auth-code-card]')).toBeVisible();
  await page.locator('[data-testid=auth-back-button]').click();
  await expect(page).not.toHaveURL(/[?&]account=/);
  await seeRealChat(page, 'Bob', 'Hello Alice');

  // 4. Back button on 2FA password step
  await clickAddAccount(page);
  await expect(page).toHaveURL(/[?&]account=2\b/);
  await expect(page.locator('[data-testid=auth-code-card]')).toBeVisible();
  await page.locator('[data-testid=auth-code-input]').fill('12345');
  await expect(page.locator('[data-testid=auth-password-card] label')).toContainText('four horses');
  await page.locator('[data-testid=auth-back-button]').click();
  await expect(page).not.toHaveURL(/[?&]account=/);
  await seeRealChat(page, 'Bob', 'Hello Alice');
});

test('adds a second account, switches, receives notifications, and logs one out while the other stays signed in', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const office = telegram.world.addUser({firstName: 'Office', phone: '15550100002'});
  office.password = twoStepPassword('correct horse', {hint: 'four horses'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100003'});
  const carol = telegram.world.addUser({firstName: 'Carol', phone: '15550100004'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  telegram.world.send(carol.id, {_: 'peerUser', user_id: office.id}, {text: 'Hello Office'});

  await boot([alice]);
  await seeRealChat(page, 'Bob', 'Hello Alice');

  // Sign in Office as account 2 (with 2FA)
  await clickAddAccount(page);
  await expect(page).toHaveURL(/[?&]account=2\b/);
  await expect(page.locator('[data-testid=auth-sign-qr-card]')).toBeVisible();
  await page.locator('[data-testid=auth-qr-cancel]').click();
  await expect(page.locator('[data-testid=auth-sign-in]')).toBeVisible();
  await page.locator('[data-testid=auth-phone-input]').fill('+1 555 010 0002');
  await page.locator('[data-testid=auth-submit]').click();
  await expect(page.locator('[data-testid=auth-code-card]')).toBeVisible();
  await page.locator('[data-testid=auth-code-input]').fill('12345');
  await expect(page.locator('[data-testid=auth-password-card] label')).toContainText('four horses');
  await page.locator('[data-testid=auth-password-input]').fill('correct horse');
  await page.locator('[data-testid=auth-password-submit]').click();
  await seeRealChat(page, 'Carol', 'Hello Office');
  await expect(page.locator('#auth-flow-root')).toHaveCount(0);

  // Back button on sign-up step (account 3 returns to account 2 via previous_account)
  await clickAddAccount(page);
  await expect(page).toHaveURL(/[?&]account=3\b/);
  await expect(page.locator('[data-testid=auth-sign-qr-card]')).toBeVisible();
  await page.locator('[data-testid=auth-qr-cancel]').click();
  await expect(page.locator('[data-testid=auth-sign-in]')).toBeVisible();
  await page.locator('[data-testid=auth-phone-input]').fill('+1 555 010 0099');
  await page.locator('[data-testid=auth-submit]').click();
  await expect(page.locator('[data-testid=auth-code-card]')).toBeVisible();
  await page.locator('[data-testid=auth-code-input]').fill('12345');
  await expect(page.locator('[data-testid=auth-sign-up-card]')).toBeVisible();
  await page.locator('[data-testid=auth-back-button]').click();
  await expect(page).toHaveURL(/[?&]account=2\b/);
  await seeRealChat(page, 'Carol', 'Hello Office');

  // Switch to Account 1 (Alice), receive notification for Account 2 (Office)
  const reqIdxBeforeSwitch = telegram.requests.length;
  await openMenu(page);
  await page.locator('.btn-menu-account-item', {hasText: 'Alice'}).click();
  await expect(page).not.toHaveURL(/[?&]account=/);
  await seeRealChat(page, 'Bob', 'Hello Alice');
  await expect.poll(() => telegram.requests.slice(reqIdxBeforeSwitch).some(
    (r) => (r.method === 'updates.getDifference' || r.method === 'updates.getState') && r.userId === office.id
  )).toBe(true);

  telegram.world.send(carol.id, {_: 'peerUser', user_id: office.id}, {text: 'Ping Office'});
  await expect.poll(() => page.evaluate(() => window.Notification.shown.map((n) => ({title: n.title, body: n.body})))).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        title: expect.stringMatching(/Carol.*Office/),
        body: 'Ping Office'
      })
    ])
  );

  await openMenu(page);
  const officeItem = page.locator('.btn-menu-account-item', {hasText: 'Office'});
  await expect(officeItem).toContainText('1');
  await officeItem.click();
  await expect(page).toHaveURL(/[?&]account=2\b/);
  await seeRealChat(page, 'Carol', 'Ping Office');

  // Log Account 2 out; Account 1 stays signed in
  await openMenu(page);
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Settings'}).click();
  await page.getByTestId('settings-profile-more').click();
  await page.getByTestId('settings-profile-logout').click();
  await page.locator('.popup-confirmation button', {hasText: 'Log Out'}).click();

  await expect(page).not.toHaveURL(/[?&]account=/);
  await seeRealChat(page, 'Bob', 'Hello Alice');
  expect(telegram.requestsOf('auth.logOut').length).toBeGreaterThan(0);
  await openMenu(page);
  await expect(page.locator('.btn-menu-account-item')).toHaveCount(0);
});
