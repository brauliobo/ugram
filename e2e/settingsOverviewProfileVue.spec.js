import {expect, test} from './fixtures';

test('renders the Vue settings profile and activates every action accessibly', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountSettingsOverviewProfileE2E} = await import(modulePath);
    mountSettingsOverviewProfileE2E();
  }, '/src/vue/settings/settingsOverviewProfileE2eHarness.js');

  const profile = page.getByTestId('settings-profile');
  await expect(profile).toBeVisible();
  await expect(profile.getByTestId('settings-profile-name')).toHaveText('Casey River');
  await expect(profile.getByTestId('settings-profile-status')).toHaveText('online');
  await expect(profile.getByTestId('settings-profile-phone')).toHaveText('+1 555 0100');
  await expect(profile.getByTestId('settings-profile-username')).toHaveText('@casey');
  await expect(profile.getByTestId('settings-profile-avatar')).toHaveText('CR');

  const qr = profile.getByTestId('settings-profile-qr');
  await qr.focus();
  await page.keyboard.press('Enter');
  const edit = profile.getByTestId('settings-profile-edit');
  await edit.focus();
  await page.keyboard.press('Space');
  const more = profile.getByTestId('settings-profile-more');
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await profile.getByTestId('settings-profile-logout').click();

  await expect.poll(() => page.evaluate(() => window.__settingsOverviewProfileE2E.getState())).toEqual({
    actions: ['refresh', 'qr', 'edit', 'logout'],
    disposed: 0,
    listenerCount: 1
  });

  await page.evaluate(() => window.__settingsOverviewProfileE2E.setLoading(true));
  await expect(profile).toHaveAttribute('aria-busy', 'true');
  await page.evaluate(() => window.__settingsOverviewProfileE2E.setError('Profile unavailable'));
  await expect(profile.getByRole('alert')).toHaveText('Profile unavailable');

  await page.setViewportSize({width: 520, height: 700});
  const copyBox = await profile.locator('.settings-profile-copy').boundingBox();
  const actionsBox = await profile.getByTestId('settings-profile-actions').boundingBox();
  expect(actionsBox.y).toBeGreaterThan(copyBox.y);

  const disposed = await page.evaluate(() => window.__settingsOverviewProfileE2E.destroy());
  expect(disposed).toBe(1);
  await expect(profile).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
