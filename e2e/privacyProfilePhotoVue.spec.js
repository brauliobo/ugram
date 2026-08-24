import { expect, test } from './fixtures';
test('mounts profile-photo privacy and preserves fallback upload cancellation cleanup', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountPrivacyProfilePhotoE2E } = await import(modulePath);
        mountPrivacyProfilePhotoE2E();
    }, '/src/vue/settings/privacyProfilePhotoE2eHarness.js');
    await expect(page.getByTestId('privacy-profile-photo-tab')).toBeVisible();
    await expect(page.getByTestId('privacy-tab-profilePhoto')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('privacy-public-photo-set')).toBeVisible();
    await page.getByTestId('privacy-public-photo-set').click();
    await expect.poll(() => page.evaluate(() => window.__privacyProfilePhotoVueE2E.uploadStarted)).toBe(true);
    await expect(page.getByTestId('privacy-public-photo-remove')).toHaveClass(/is-uploading/);
    await page.getByTestId('privacy-public-photo-remove').click();
    await expect.poll(() => page.evaluate(() => window.__privacyProfilePhotoVueE2E.uploadCancelled)).toBe(true);
    await page.evaluate(() => window.__privacyProfilePhotoVueE2E.destroy());
    await expect(page.locator('.privacy-profile-photo-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
