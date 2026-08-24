import { expect, test } from './fixtures';
test('mounts every passcode/passkeys Vue leaf and cleans up without secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountPasscodeLockE2E } = await import(modulePath);
        mountPasscodeLockE2E();
    }, '/src/vue/settings/passcodeLockE2eHarness.js');
    await expect(page.getByTestId('passcode-lock-turn-on')).toBeVisible();
    await expect(page.getByTestId('passcode-lock-enabled')).toBeVisible();
    await expect(page.getByTestId('passcode-lock-auto-lock')).toBeVisible();
    await expect(page.getByTestId('passcode-enter-password')).toBeVisible();
    await expect(page.getByTestId('passkeys-settings')).toBeVisible();
    await expect(page.getByTestId('passkey-row-preview-key')).toBeVisible();
    await expect(page.getByTestId('passkey-create')).toBeVisible();
    await page.getByTestId('passcode-lock-shortcut-toggle').click();
    await expect(page.getByTestId('passcode-lock-shortcut-builder')).toBeVisible();
    await page.evaluate(() => window.__passcodeLockVueE2E.destroy());
    await expect(page.getByTestId('passcode-lock-settings')).toHaveCount(0);
    await expect(page.getByTestId('passcode-enter-password')).toHaveCount(0);
    await expect(page.getByTestId('passkeys-settings')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
