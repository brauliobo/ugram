import { expect, test } from './fixtures';
test('renders and manages a connected bot session without secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountConnectedBotSessionE2E } = await import(modulePath);
        mountConnectedBotSessionE2E();
    }, '/src/vue/settings/connectedBotSessionE2eHarness.js');
    await expect(page.getByTestId('connected-bot-session')).toBeVisible();
    await expect(page.getByTestId('connected-bot-session-header')).toContainText('Preview bot');
    await expect(page.getByTestId('connected-bot-session-header')).toContainText('@preview_bot');
    await expect(page.getByTestId('connected-bot-session-details')).toContainText('Preview browser');
    await expect(page.getByTestId('connected-bot-session-details')).toContainText('Testland');
    await page.getByTestId('connected-bot-session-profile').click();
    await page.getByTestId('connected-bot-session-manage').click();
    await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.profileCalls.length)).toBe(1);
    await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.automationCalls)).toBe(1);
    await page.getByTestId('connected-bot-session-terminate').click();
    await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.managerCalls)).toEqual(['73']);
    await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.confirmCalls)).toBe(1);
    await page.evaluate(() => window.__connectedBotSessionVueE2E.setUpdateFailure(true));
    await page.getByTestId('connected-bot-session-terminate').click();
    await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.errorCalls)).toBe(1);
    await page.evaluate(() => window.__connectedBotSessionVueE2E.dispatchUpdate({
        _: 'connectedBot',
        bot_id: 73,
        date: 1700000000,
        device: 'Updated browser',
        location: 'Updated location'
    }));
    await expect(page.getByTestId('connected-bot-session-details')).toContainText('Updated browser');
    await expect(page.getByTestId('connected-bot-session-details')).toContainText('Updated location');
    await page.evaluate(() => window.__connectedBotSessionVueE2E.dispatchUpdate({
        _: 'connectedBot',
        bot_id: 74,
        date: 1700000000,
        device: 'Other browser',
        location: 'Other location'
    }));
    await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.closed)).toBe(true);
    const closeCalls = await page.evaluate(() => window.__connectedBotSessionVueE2E.closeCalls);
    await page.evaluate(() => window.__connectedBotSessionVueE2E.destroy());
    await expect(page.locator('.connected-bot-session-e2e-host')).toHaveCount(0);
    expect(closeCalls).toBe(1);
    expect(runtimeErrors).toEqual([]);
});
