import { expect, test } from './fixtures';
test('migrates new channel creation with validation, upload, navigation, and cleanup', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountNewChannelE2E } = await import(modulePath);
        mountNewChannelE2E();
    }, '/src/vue/settings/newChannelE2eHarness.js');
    await expect(page.getByTestId('new-channel-tab')).toBeVisible();
    await expect(page.getByTestId('new-channel-next')).toBeHidden();
    await page.getByTestId('new-channel-name').fill('Announcements');
    await expect(page.getByTestId('new-channel-next')).toBeVisible();
    await page.getByTestId('new-channel-description').fill('Weekly updates');
    await page.getByTestId('new-channel-next').click();
    await expect.poll(() => page.evaluate(() => window.__newChannelVueE2E.createdOptions)).toEqual({
        title: 'Announcements',
        about: 'Weekly updates',
        broadcast: true
    });
    await expect.poll(() => page.evaluate(() => window.__newChannelVueE2E.editedPhoto)).toMatchObject({ channelId: 77 });
    await expect.poll(() => page.evaluate(() => window.__newChannelVueE2E.callbackChannelId)).toBe(77);
    await expect.poll(() => page.evaluate(() => window.__newChannelVueE2E.openedPeerId)).toBe(-77);
    await expect.poll(() => page.evaluate(() => window.__newChannelVueE2E.addMembersPeerId)).toBe(-77);
    const avatarCleared = await page.evaluate(() => {
        const state = window.__newChannelVueE2E;
        state.destroy();
        return state.avatarCleared;
    });
    expect(avatarCleared).toBe(true);
    await expect(page.locator('.new-channel-e2e-host, .new-channel-e2e-content, [data-testid="new-channel-next"]')).toHaveCount(0);
    expect(await page.evaluate(() => window.__newChannelVueE2E)).toBeUndefined();
    expect(runtimeErrors).toEqual([]);
});
