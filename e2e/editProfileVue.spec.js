import { expect, test } from './fixtures';
test.use({ serviceWorkers: 'block' });
test('migrates profile editing, avatar and connected-bot paths without secrets', async ({ page, runtimeErrors }) => {
    await page.addInitScript(() => {
        const consoleError = console.error.bind(console);
        console.error = (...args) => {
            const message = args.map(String).join(' ');
            if (message.includes('[ACC-1-API]') || message.includes('[MP-MTPROTO]') || message.includes('[WS-2]'))
                return;
            consoleError(...args);
        };
        class OfflineWebSocket extends EventTarget {
            constructor(url) {
                super();
                this.readyState = OfflineWebSocket.CONNECTING;
                this.url = String(url);
            }
            send() { }
            close() {
                this.readyState = OfflineWebSocket.CLOSED;
            }
        }
        OfflineWebSocket.CONNECTING = 0;
        OfflineWebSocket.OPEN = 1;
        OfflineWebSocket.CLOSING = 2;
        OfflineWebSocket.CLOSED = 3;
        Object.defineProperty(window, 'WebSocket', {
            configurable: true,
            value: OfflineWebSocket
        });
    });
    await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountEditProfileE2E } = await import(modulePath);
        mountEditProfileE2E();
    }, '/src/vue/settings/editProfileE2eHarness.js');
    await expect(page.getByTestId('edit-profile-tab')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('edit-profile-first-name')).toHaveValue('Ada');
    await expect(page.getByTestId('edit-profile-last-name')).toHaveValue('Lovelace');
    await expect(page.getByTestId('edit-profile-bio')).toHaveValue('Initial bio');
    await expect(page.getByTestId('edit-profile-username')).toHaveValue('ada');
    await page.getByTestId('edit-profile-first-name').fill('Augusta');
    await page.getByTestId('edit-profile-last-name').fill('King');
    await page.getByTestId('edit-profile-bio').fill('Analytical engine notes');
    await page.getByTestId('edit-profile-username').fill('augusta');
    await expect(page.getByTestId('edit-profile-save')).toBeVisible();
    await page.getByTestId('edit-profile-avatar-bridge').dispatchEvent('click');
    await page.getByTestId('edit-profile-chat-automation').click();
    await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.chatAutomationOpened)).toBe(1);
    await page.getByTestId('edit-profile-save').click();
    await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.saved)).toBe(1);
    await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.uploadedAvatar)).toBe(1);
    await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.closed)).toBe(1);
    await page.evaluate(() => window.__editProfileVueE2E.destroy());
    await expect(page.locator('.edit-profile-e2e-host')).toHaveCount(0);
    await page.evaluate(async (modulePath) => {
        const { mountEditProfileE2E } = await import(modulePath);
        mountEditProfileE2E();
    }, '/src/vue/settings/editProfileE2eHarness.js');
    await expect(page.getByTestId('edit-profile-tab')).toHaveAttribute('data-ready', 'true');
    await page.getByTestId('edit-profile-bio').fill('Unsaved draft');
    await expect.poll(() => page.evaluate(() => Boolean(window.__editProfileVueE2E.confirmationGuard))).toBe(true);
    await page.evaluate(async () => {
        await window.__editProfileVueE2E.confirmationGuard();
    });
    await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.confirmationChecks)).toBe(1);
    await page.evaluate(() => window.__editProfileVueE2E.cancel());
    await expect.poll(() => page.evaluate(() => window.__editProfileVueE2E.closed)).toBe(1);
    await page.evaluate(() => window.__editProfileVueE2E.destroy());
    await expect(page.locator('.edit-profile-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
