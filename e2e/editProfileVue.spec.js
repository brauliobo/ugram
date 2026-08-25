import {expect, test} from './fixtures';

test.use({serviceWorkers: 'block'});

async function mount(page) {
  await page.evaluate(async(modulePath) => {
    const {mountEditProfileE2E} = await import(modulePath);
    mountEditProfileE2E();
  }, '/src/vue/settings/editProfileE2eHarness.js');
  await expect(page.getByTestId('edit-profile-tab')).toHaveAttribute('data-ready', 'true');
}

test('activates every Edit Profile action through the native Vue surface', async({page, runtimeErrors}) => {
  await page.addInitScript(() => {
    const consoleError = console.error.bind(console);
    console.error = (...args) => {
      const message = args.map(String).join(' ');
      if(message.includes('[ACC-1-API]') || message.includes('[MP-MTPROTO]') || message.includes('[WS-2]'))
        return;
      consoleError(...args);
    };
    class OfflineWebSocket extends EventTarget {
      constructor(url) {
        super();
        this.readyState = OfflineWebSocket.CONNECTING;
        this.url = String(url);
      }
      send() {}
      close() {
        this.readyState = OfflineWebSocket.CLOSED;
      }
    }
    OfflineWebSocket.CONNECTING = 0;
    OfflineWebSocket.OPEN = 1;
    OfflineWebSocket.CLOSING = 2;
    OfflineWebSocket.CLOSED = 3;
    Object.defineProperty(window, 'WebSocket', {configurable: true, value: OfflineWebSocket});
  });
  await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
  await mount(page);

  await expect(page.getByTestId('edit-profile-first-name')).toHaveValue('Ada');
  await expect(page.getByTestId('edit-profile-last-name')).toHaveValue('Lovelace');
  await expect(page.getByTestId('edit-profile-bio')).toHaveValue('Initial bio');
  await expect(page.getByTestId('edit-profile-username')).toHaveValue('ada');
  for(const width of [390, 768]) {
    await page.setViewportSize({width, height: 720});
    await expect(page.getByTestId('edit-profile-avatar')).toBeVisible();
    expect(await page.getByTestId('edit-profile-tab').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  }
  await page.setViewportSize({width: 800, height: 600});

  await page.getByTestId('edit-profile-avatar').click();
  await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.avatarSelected)).toBe(1);
  await page.getByTestId('edit-profile-birthday').click();
  await expect(page.getByTestId('edit-profile-birthday')).toHaveCount(0);

  await page.getByTestId('edit-profile-username-ada').click();
  await expect(page.getByTestId('edit-profile-username')).toBeFocused();
  await page.getByTestId('edit-profile-username-notes').click();
  await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.usernameToggles.length)).toBe(1);
  await page.getByTestId('edit-profile-username-up-notes').click();
  await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.usernameOrders[0])).toEqual(['ada', 'notes', 'engine']);

  await page.getByTestId('edit-profile-personal-channel').click();
  await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.pickerValues)).toEqual([40]);
  await page.getByTestId('edit-profile-personal-channel').click();
  await page.getByTestId('edit-profile-personal-channel').click();
  await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.pickerValues)).toEqual([40, 0, 40]);

  await page.getByTestId('edit-profile-chat-automation').click();
  await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.chatAutomationOpened)).toBe(1);

  await page.getByTestId('edit-profile-username').fill('for_sale');
  await page.getByTestId('edit-profile-username').blur();
  await expect(page.getByTestId('edit-profile-purchase-username')).toHaveAttribute('href', 'https://fragment.com/username/for_sale');
  await page.getByTestId('edit-profile-username').fill('augusta');
  await page.getByTestId('edit-profile-username').blur();
  await expect(page.getByTestId('edit-profile-username-status')).toContainText('available');

  await page.getByTestId('edit-profile-first-name').fill('Augusta');
  await page.getByTestId('edit-profile-last-name').fill('King');
  await page.getByTestId('edit-profile-bio').fill('Analytical engine notes');
  await page.getByTestId('edit-profile-save').click();
  await expect.poll(() => page.evaluate(() => ({
    saved: window.__editProfileVueE2E.saved,
    uploadedAvatar: window.__editProfileVueE2E.uploadedAvatar,
    updatedUsername: window.__editProfileVueE2E.updatedUsername,
    personalChannelUpdates: window.__editProfileVueE2E.personalChannelUpdates,
    closed: window.__editProfileVueE2E.closed
  }))).toEqual({saved: 1, uploadedAvatar: 1, updatedUsername: 'augusta', personalChannelUpdates: [40], closed: 1});

  await page.evaluate(() => window.__editProfileVueE2E.destroy());
  await expect(page.locator('.edit-profile-e2e-host')).toHaveCount(0);

  await mount(page);
  await page.getByTestId('edit-profile-bio').fill('Unsaved draft');
  await page.evaluate(async() => window.__editProfileVueE2E.confirmationGuard());
  await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.confirmationChecks)).toBe(1);
  await page.evaluate(() => window.__editProfileVueE2E.cancel());
  await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.closed)).toBe(1);
  await page.evaluate(() => window.__editProfileVueE2E.destroy());
  await expect(page.locator('.edit-profile-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
