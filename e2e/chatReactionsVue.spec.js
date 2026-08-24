import { expect, test } from './fixtures';
test('migrates chat reactions controls and saves the manager-backed selection', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountChatReactionsE2E } = await import(modulePath);
        mountChatReactionsE2E();
    }, '/src/vue/settings/chatReactionsE2eHarness.js');
    await expect(page.getByTestId('chat-reactions-tab')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('chat-reactions-mode-some')).toBeVisible();
    await expect(page.getByTestId('chat-reaction-👍').locator('input')).toBeChecked();
    await page.getByTestId('chat-reactions-mode-all').click();
    await expect(page.getByTestId('chat-reactions-mode-all').locator('input')).toBeChecked();
    await expect.poll(() => page.evaluate(() => window.__chatReactionsVueE2E.saves.length), { timeout: 5000 }).toBe(1);
    await expect.poll(() => page.evaluate(() => window.__chatReactionsVueE2E.saves[0]._)).toBe('chatReactionsAll');
    await page.getByTestId('chat-reactions-mode-none').click();
    await expect.poll(() => page.evaluate(() => window.__chatReactionsVueE2E.saves.length), { timeout: 5000 }).toBe(2);
    await expect.poll(() => page.evaluate(() => window.__chatReactionsVueE2E.saves[1]._)).toBe('chatReactionsNone');
    await page.evaluate(() => window.__chatReactionsVueE2E.destroy());
    await expect(page.locator('.chat-reactions-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
