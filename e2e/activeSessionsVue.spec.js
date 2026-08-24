import { expect, test } from './fixtures';
test('mounts active session leaves with manager-backed rows and cleans up without secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountActiveSessionsE2E } = await import(modulePath);
        mountActiveSessionsE2E();
    }, '/src/vue/settings/activeSessionsE2eHarness.js');
    await expect(page.getByTestId('active-sessions-current-section')).toBeVisible();
    await expect(page.getByTestId('active-session-current')).toBeVisible();
    await expect(page.getByTestId('active-session-row')).toHaveCount(2);
    await expect(page.locator('[data-testid="active-session-row"][data-business-bot]')).toBeVisible();
    await expect(page.getByTestId('active-web-sessions-terminate-all')).toBeVisible();
    await expect(page.getByTestId('active-web-session-row')).toHaveCount(2);
    await page.locator('[data-testid="active-session-row"][data-business-bot]').click();
    await expect.poll(() => page.evaluate(() => window.__activeSessionsVueE2E.openedConnectedBotId)).toBe(73);
    await page.evaluate(() => window.__activeSessionsVueE2E.destroy());
    await expect(page.locator('.active-sessions-e2e-host, .active-web-sessions-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
