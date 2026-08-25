import {expect, test} from './fixtures';

test('renders and cleans up native Vue session avatars', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountSessionAvatarE2e} = await import(modulePath);
    mountSessionAvatarE2e();
  }, '/src/vue/settings/sessionAvatarE2eHarness.js');

  const fallback = page.locator('.session-avatar-e2e-host .session-avatar');
  const saved = page.locator('.session-avatar-saved-e2e-host .session-avatar');
  await expect(fallback.locator('.avatar-abbreviation')).toHaveText('AE');
  await expect(saved).toHaveAttribute('aria-label', 'Saved Messages');
  await expect(saved.locator('.avatar-icon-saved.identity-circle__content')).toBeVisible();

  await page.evaluate(() => window.__sessionAvatarVueE2E.showImage());
  await expect(fallback.locator('img.avatar-photo')).toBeVisible();
  await expect(fallback.locator('.avatar-abbreviation')).toHaveCount(0);

  await page.evaluate(() => window.__sessionAvatarVueE2E.failImage());
  await expect(fallback).toHaveAttribute('data-photo-state', 'error');
  await expect(fallback.locator('img, .avatar-abbreviation')).toHaveCount(0);

  await page.evaluate(() => window.__sessionAvatarVueE2E.destroy());
  await expect(page.locator('.session-avatar-e2e-host, .session-avatar-saved-e2e-host')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__sessionAvatarVueE2E.disposeCalls)).toBe(2);
  expect(runtimeErrors).toEqual([]);
});
