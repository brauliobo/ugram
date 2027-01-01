import {holdAppStart} from './startup';
import {expect, test} from '../telegram';

async function enablePasscode(page) {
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
}

test('enables passcode, locks across two tabs, stays locked on reload, and unlocks both tabs', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  await boot([alice]);

  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');

  const {authKey} = [...telegram.sessions.values()].find((session) => session.userId === alice.id);

  // Enable passcode on Tab 1 through Settings -> Privacy and Security -> Passcode Lock.
  await enablePasscode(page);
  await page.getByTestId('passcode-lock-auto-lock').click();
  await page.locator('[data-testid=passcode-auto-lock-option][data-value="5"]').click();
  await telegram.request('account.updateDeviceLocked', ({period}) => period === 300);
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
      cipher: Array.from(cipher)
    };
  });
  expect(encrypted.plain).toBeNull();
  const stored = Buffer.from(encrypted.cipher).toString('latin1');
  expect(stored.length).toBeGreaterThan(authKey.length);
  for(const secret of ['user_auth', 'account1', 'auth_key', authKey]) {
    expect(stored).not.toContain(secret);
  }

  // Open Tab 2 in the same browser context; it shares the unlocked session key from the worker.
  const page2 = await page.context().newPage();
  await page2.goto(page.url());
  await expect(page2.locator('body')).not.toHaveAttribute('data-ugram-cold-snapshot', '1');
  await expect(page2.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');

  // Lock from Tab 1 -> both Tab 1 and Tab 2 lock (terminating worker and reloading both tabs).
  const reload1 = page.waitForNavigation({waitUntil: 'domcontentloaded'});
  const reload2 = page2.waitForNavigation({waitUntil: 'domcontentloaded'});
  await page.locator('.sidebar-lock-button').click();
  await telegram.request('account.updateDeviceLocked', ({period}) => period === 1);
  await Promise.all([reload1, reload2]);
  await expect(page.locator('[data-testid="passcode-lock-screen"]')).toBeVisible();
  await page2.bringToFront();
  await expect(page2.locator('[data-testid="passcode-lock-screen"]')).toBeVisible();

  // Reload Tab 1 -> stays locked and refuses wrong passcode before unlocking both tabs.
  await page.bringToFront();
  const start = await holdAppStart(page);
  await page.reload({waitUntil: 'commit'});
  await page.waitForFunction(() => document.readyState !== 'loading');
  await expect(page.getByTestId('ugram-cold-shell')).toHaveCount(0);
  start();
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

test('keeps booting when a second tab connects without tabState while the previous tab closes under passcode', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  await boot([alice]);

  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');

  // Enable Passcode Lock so DeferredIsUsingPasscode is true inside the SharedWorker.
  await enablePasscode(page);

  // Open Tab 2 and gate its outgoing `tabState` and `isLocked` until Tab 1 finishes
  // disconnecting in the SharedWorker (`tabsUpdated([])`), forcing:
  // onTabConnect(tab2) -> onTabDisconnect(tab1) while tab2 still has `state: undefined`.
  const page2 = await page.context().newPage();
  await page2.addInitScript(() => {
    const gated = [];
    window.__portAttached = false;
    window.__sawTab1Disconnect = false;
    window.__releaseHandshake = () => {
      window.__handshakeReleased = true;
      for(const send of gated.splice(0)) {
        send();
      }
    };
    const isTask = (msg, name) => {
      if(!msg || typeof msg !== 'object') return false;
      if(msg.type === 'batch' && Array.isArray(msg.payload)) {
        return msg.payload.some((inner) => isTask(inner, name));
      }
      return msg.type === 'invoke' && msg.payload?.type === name;
    };
    const origStart = MessagePort.prototype.start;
    MessagePort.prototype.start = function(...args) {
      this.addEventListener('message', (event) => {
        const check = (msg) => {
          if(!msg || typeof msg !== 'object') return false;
          if(msg.type === 'batch' && Array.isArray(msg.payload)) return msg.payload.some(check);
          return msg.type === 'invoke' && msg.payload?.type === 'tabsUpdated' && Array.isArray(msg.payload.payload) && msg.payload.payload.filter(Boolean).length === 0;
        };
        if(check(event.data)) {
          window.__sawTab1Disconnect = true;
        }
      });
      return origStart.apply(this, args);
    };
    const origPostMessage = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function(data, ...rest) {
      if(isTask(data, 'environment')) {
        window.__portAttached = true;
      }
      if(!window.__handshakeReleased && (isTask(data, 'tabState') || isTask(data, 'isLocked'))) {
        gated.push(() => origPostMessage.call(this, data, ...rest));
        return;
      }
      return origPostMessage.call(this, data, ...rest);
    };
  });

  const url = page.url();
  await page2.goto(url, {waitUntil: 'domcontentloaded'});
  await expect.poll(() => page2.evaluate(() => window.__portAttached)).toBe(true);

  // Close Tab 1 and wait until the SharedWorker actually runs deleteTab(tab1) (`tabsUpdated([])`)
  // while Tab 2 is connected without `tabState`.
  await page.close();
  await expect.poll(() => page2.evaluate(() => window.__sawTab1Disconnect)).toBe(true);
  await page2.evaluate(() => window.__releaseHandshake());

  await expect(page2.locator('.chatlist-chat', {hasText: 'Bob'})).toContainText('Hello Alice');
  await page2.close();
});

test('locks by shortcut and keeps the retry limit across reloads', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  await boot([alice]);
  await enablePasscode(page);
  await page.getByTestId('passcode-lock-shortcut-toggle').click();
  await expect(page.getByTestId('passcode-lock-shortcut-toggle').locator('input')).toBeChecked();
  await page.getByRole('navigation', {name: 'Main navigation'}).getByRole('button', {name: 'Chats'}).click();
  const reload = page.waitForEvent('domcontentloaded');
  await page.keyboard.press('Alt+KeyL');
  await reload;
  await expect(page.getByTestId('passcode-lock-screen')).toHaveCount(1);
  const input = page.getByTestId('passcode-lock-input');
  const error = page.locator('#passcode-lock-error');
  const submit = async(value, message) => {
    await input.fill(value);
    await expect(error).toBeHidden();
    await page.getByTestId('passcode-lock-submit').click();
    await expect(error).toContainText(message);
  };
  for(let attempt = 0; attempt < 5; ++attempt) await submit('000' + attempt, 'Wrong passcode');
  await submit('0005', 'Too many attempts');
  await page.reload();
  await submit('1234', 'Too many attempts');
  await expect(page.getByTestId('passcode-lock-screen')).toBeVisible();
});
