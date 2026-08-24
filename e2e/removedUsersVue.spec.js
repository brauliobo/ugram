import { expect, test } from './fixtures';
test('migrates removed-user management and cleans up selector resources', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountRemovedUsersE2E } = await import(modulePath);
        mountRemovedUsersE2E();
    }, '/src/vue/settings/removedUsersE2eHarness.js');
    await expect(page.getByTestId('removed-users-tab')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('removed-user-row')).toContainText('Removed preview');
    await page.getByTestId('removed-users-add').click();
    await expect.poll(() => page.evaluate(() => window.__removedUsersVueE2E.addCalls)).toBe(1);
    const cleanup = await page.evaluate(() => {
        const state = window.__removedUsersVueE2E;
        state.destroy();
        return state.selectorDestroyed;
    });
    expect(cleanup).toBe(1);
    await expect(page.locator('.removed-users-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
