import {expect, test} from './fixtures';

test('profile-photo privacy keeps upload cancellation responsive and cleans up', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountPrivacyProfilePhotoE2E} = await import(modulePath);
    mountPrivacyProfilePhotoE2E();
  }, '/src/vue/settings/privacyProfilePhotoE2eHarness.js');

  const tab = page.getByTestId('privacy-profile-photo-tab');
  await expect(tab).toBeVisible();
  await expect(page.getByTestId('privacy-tab-profilePhoto')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('privacy-public-photo-set')).toBeEnabled();
  await page.getByTestId('privacy-public-photo-set').click();
  await expect.poll(() => page.evaluate(() => window.__privacyProfilePhotoVueE2E.uploadStarted)).toBe(true);
  const cancel = page.getByTestId('privacy-public-photo-remove');
  await expect(cancel).toHaveClass(/is-uploading/);
  await expect(cancel).toHaveAttribute('aria-label', /Cancel/i);
  await cancel.click();
  await expect.poll(() => page.evaluate(() => window.__privacyProfilePhotoVueE2E.uploadCancelled)).toBe(true);
  await expect(page.getByTestId('privacy-public-photo-remove')).toHaveCount(0);
  await expect(page.getByTestId('privacy-public-photo-set')).toBeEnabled();
  await expect.poll(() => page.evaluate(() => window.__privacyProfilePhotoVueE2E.errors)).toBe(0);

  await page.evaluate(() => window.__privacyProfilePhotoVueE2E.destroy());
  await expect(page.locator('.privacy-profile-photo-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
