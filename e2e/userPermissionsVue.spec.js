import { expect, test } from './fixtures';
test('mounts chat restrictions and community admin permissions with manager-backed saves', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountUserPermissionsE2E } = await import(modulePath);
        mountUserPermissionsE2E();
    }, '/src/vue/settings/userPermissionsE2eHarness.js');
    const chat = page.locator('.user-permissions-e2e-chat');
    const community = page.locator('.user-permissions-e2e-community');
    await expect(chat.getByTestId('user-permissions-tab')).toHaveAttribute('data-ready', 'true');
    await expect(community.getByTestId('user-permissions-tab')).toHaveAttribute('data-ready', 'true');
    await chat.getByTestId('user-permissions-field-send_photos').locator('input').evaluate((input) => {
        input.click();
    });
    await chat.getByTestId('user-permissions-save').click();
    await community.getByTestId('user-permissions-field-change_info').locator('input').evaluate((input) => {
        input.click();
    });
    await community.getByTestId('user-permissions-save').click();
    await expect.poll(() => page.evaluate(() => {
        const state = window.__userPermissionsVueE2E;
        return {
            chatCloseCalls: state.chatCloseCalls,
            communityCloseCalls: state.communityCloseCalls,
            chatRestrictionRights: state.chatRestrictionRights,
            communityAdminRights: state.communityAdminRights,
            errors: state.errors
        };
    })).toMatchObject({
        chatCloseCalls: 1,
        communityCloseCalls: 1,
        chatRestrictionRights: {
            pFlags: { send_photos: true }
        },
        communityAdminRights: {
            pFlags: expect.not.objectContaining({ change_info: true })
        },
        errors: []
    });
    await page.evaluate(() => window.__userPermissionsVueE2E.destroy());
    await expect(page.locator('.user-permissions-e2e-root')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
