import { expect, test } from './fixtures';
test('migrates bot profile editing with manager saves and cleanup without secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountEditBotE2E } = await import(modulePath);
        mountEditBotE2E();
    }, '/src/vue/settings/editBotE2eHarness.js');
    await expect(page.getByTestId('edit-bot-tab')).toBeVisible();
    await expect(page.getByTestId('edit-bot-username')).toHaveValue('testbot');
    await expect(page.getByTestId('edit-bot-save')).toBeHidden();
    await page.getByTestId('edit-bot-name').fill('Renamed Bot');
    await page.getByTestId('edit-bot-about').fill('Updated about');
    await page.getByTestId('edit-bot-username').fill('renamedbot');
    await expect.poll(() => page.evaluate(() => window.__editBotVueE2E.checkedUsernames)).toEqual(['renamedbot']);
    await expect(page.getByTestId('edit-bot-save')).toBeVisible();
    await page.getByTestId('edit-bot-save').click();
    await expect.poll(() => page.evaluate(() => window.__editBotVueE2E.setBotInfo)).toEqual({
        botId: 10,
        name: 'Renamed Bot',
        about: 'Updated about'
    });
    await expect.poll(() => page.evaluate(() => window.__editBotVueE2E.updatedUsername)).toBe('renamedbot');
    await expect.poll(() => page.evaluate(() => window.__editBotVueE2E.closed)).toBe(1);
    const avatarCleared = await page.evaluate(() => {
        const state = window.__editBotVueE2E;
        state.destroy();
        return state.avatarCleared;
    });
    expect(avatarCleared).toBe(true);
    await expect(page.locator('.edit-bot-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
