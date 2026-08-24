import { expect, test } from './fixtures';
test('migrates private search state and starts the manager-backed search', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountPrivateSearchE2E } = await import(modulePath);
        mountPrivateSearchE2E();
    }, '/src/vue/settings/privateSearchE2eHarness.js');
    await expect(page.getByTestId('private-search-tab')).toHaveCount(1);
    await expect(page.locator('.private-search-e2e-host .input-search-input')).toHaveValue('invoice');
    await expect.poll(() => page.evaluate(() => window.__privateSearchVueE2E.begins)).toEqual([
        { peerId: 31, threadId: 4, query: 'invoice' }
    ]);
    await page.evaluate(() => window.__privateSearchVueE2E.destroy());
    await expect(page.locator('.private-search-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
