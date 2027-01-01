import {expect, test} from '../telegram';

test('enables passcode, locks across two tabs, stays locked on reload, and unlocks both tabs', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  await boot([alice]);

  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');

  // Enable passcode on Tab 1 through Settings -> Privacy and Security -> Passcode Lock.
  await page.locator('.sidebar-tools-button').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Settings'}).click();
  await page.locator('[data-testid="settings-row-privacy"]').click();
  await page.locator('[data-testid="privacy-row-passcode"]:not([aria-disabled="true"])').click();
  await expect(page.locator('.privacy-and-security-container')).not.toHaveClass(/\bactive\b/);
  await page.locator('[data-testid="passcode-lock-turn-on"]').click();
  const enterStep = page.locator('[data-testid="passcode-enter-password"]', {hasText: 'Next'});
  await enterStep.locator('[data-testid="passcode-enter-input"]').fill('1234');
  await enterStep.locator('[data-testid="passcode-enter-submit"]').click();
  const confirmStep = page.locator('[data-testid="passcode-enter-password"]', {hasText: 'Set passcode'});
  await confirmStep.locator('[data-testid="passcode-enter-input"]').fill('1234');
  await confirmStep.locator('[data-testid="passcode-enter-submit"]').click();
  await expect(page.locator('[data-testid="passcode-lock-enabled"]')).toBeVisible();
  await page.getByRole('navigation', {name: 'Main navigation'}).getByRole('button', {name: 'Chats'}).click();
  await expect(page.locator('.sidebar-lock-button')).toBeVisible();

  // Verify localStorage moved to encrypted payload in IndexedDB.
  const encrypted = await page.evaluate(async() => {
    const cipher = await new Promise((resolve, reject) => {
      const request = indexedDB.open('tweb-common');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const getRequest = db.transaction('localStorage__encrypted', 'readonly').objectStore('localStorage__encrypted').get('data');
        getRequest.onerror = () => reject(getRequest.error);
        getRequest.onsuccess = () => {
          db.close();
          resolve(getRequest.result);
        };
      };
    });
    return {
      plain: localStorage.getItem('user_auth'),
      cipherLength: cipher?.byteLength || 0
    };
  });
  expect(encrypted.plain).toBeNull();
  expect(encrypted.cipherLength).toBeGreaterThan(0);

  // Open Tab 2 in the same browser context; it shares the unlocked session key from the worker.
  const page2 = await page.context().newPage();
  await page2.goto(page.url());
  await expect(page2.locator('body')).not.toHaveAttribute('data-ugram-cold-snapshot', '1');
  await expect(page2.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');

  // Lock from Tab 1 -> both Tab 1 and Tab 2 lock (terminating worker and reloading both tabs).
  const reload1 = page.waitForNavigation({waitUntil: 'domcontentloaded'});
  const reload2 = page2.waitForNavigation({waitUntil: 'domcontentloaded'});
  await page.locator('.sidebar-lock-button').click();
  await Promise.all([reload1, reload2]);
  await expect(page.locator('[data-testid="passcode-lock-screen"]')).toBeVisible();
  await page2.bringToFront();
  await expect(page2.locator('[data-testid="passcode-lock-screen"]')).toBeVisible();

  // Reload Tab 1 -> stays locked and refuses wrong passcode before unlocking both tabs.
  await page.bringToFront();
  await page.reload();
  await expect(page.locator('[data-testid="passcode-lock-screen"]')).toBeVisible();

  await page.locator('[data-testid="passcode-lock-input"]').fill('0000');
  await page.locator('[data-testid="passcode-lock-submit"]').click();
  await expect(page.locator('#passcode-lock-error')).toBeVisible();

  await page.locator('[data-testid="passcode-lock-input"]').fill('1234');
  await page.locator('[data-testid="passcode-lock-submit"]').click();
  await expect(page.locator('[data-testid="passcode-lock-screen"]')).toHaveCount(0);
  await expect(page2.locator('[data-testid="passcode-lock-screen"]')).toHaveCount(0);
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');

  await page2.close();
});
