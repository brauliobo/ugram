import {expect, test} from './fixtures';
test('migrates privacy and security settings with manager-backed controls and cleanup', async({page, runtimeErrors}) => {
    await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
    await page.evaluate(async(modulePath) => {
        const {mountPrivacyAndSecurityE2E} = await import(modulePath);
        mountPrivacyAndSecurityE2E();
    }, '/src/vue/settings/privacyAndSecurityE2eHarness.js');
    await expect(page.getByTestId('privacy-and-security-settings')).toBeVisible();
    await expect(page.getByTestId('privacy-row-blocked-users')).toContainText('2');
    await expect(page.getByTestId('privacy-row-calls')).toBeVisible();
    await expect(page.getByTestId('privacy-row-gifts')).toBeVisible();
    await expect(page.getByTestId('privacy-new-chats-toggle')).toBeVisible();
    await expect(page.getByTestId('privacy-sensitive-toggle')).toBeVisible();
    await page.getByTestId('privacy-row-blocked-users').focus();
    await page.keyboard.press('Enter');
    await page.getByTestId('privacy-row-web-sessions').click();
    await page.getByTestId('privacy-row-passcode').click();
    await page.getByTestId('privacy-row-two-factor').click();
    await page.getByTestId('privacy-row-login-email').click();
    await page.getByTestId('privacy-row-passkeys').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => window.__privacyAndSecurityVueE2E.openedPasskeys)).toBe(true);
    await page.getByTestId('privacy-row-calls').click();
    await expect.poll(() => page.evaluate(() => window.__privacyAndSecurityVueE2E.openedPrivacyTab)).toBe('privacyCalls');
    await page.getByTestId('privacy-row-auto-delete').click();
    await expect.poll(() => page.evaluate(() => window.__privacyAndSecurityVueE2E.openedAutoDelete)).toBe(true);
    await page.getByTestId('privacy-new-chats-toggle').click();
    await page.getByTestId('privacy-sensitive-toggle').click();
    await expect(page.getByTestId('privacy-sensitive-toggle').locator('input')).toBeChecked();
    await page.evaluate(() => window.__privacyAndSecurityVueE2E.destroy());
    await expect(page.locator('.privacy-and-security-e2e-host, .privacy-and-security-e2e-header')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__privacyAndSecurityVueE2E.savedGlobalSettings.length)).toBe(1);
    await expect.poll(() => page.evaluate(() => window.__privacyAndSecurityVueE2E.savedContentSettings)).toEqual([true]);
    await expect.poll(() => page.evaluate(() => window.__privacyAndSecurityVueE2E.navigationCalls.map(({target}) => target))).toEqual(expect.arrayContaining([
        'blockedUsers',
        'activeWebSessions',
        'passcodeLock',
        'twoFactorSetup',
        'changeLoginEmail',
        'passkeys',
        'privacyCalls',
        'autoDelete'
    ]));
    expect(runtimeErrors).toEqual([]);
});
