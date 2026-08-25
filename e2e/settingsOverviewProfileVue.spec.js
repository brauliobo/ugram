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

test('runs every native Settings overview action and cleans its dialog boundary', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountSettingsOverviewE2E} = await import(modulePath);
    mountSettingsOverviewE2E({rtl: true});
  }, '/src/vue/settings/settingsOverviewE2eHarness.js');

  await page.evaluate(() => window.__settingsOverviewE2E.actions.premium());
  const popup = page.getByTestId('settings-action-popup');
  await expect(popup).toHaveAttribute('dir', 'rtl');
  await expect(popup.getByRole('dialog', {name: 'Telegram Premium'})).toBeVisible();
  const premiumPlan = popup.getByTestId('settings-premium-plan-1');
  await premiumPlan.focus();
  await page.keyboard.press('Enter');
  await expect(popup).toHaveCount(0);
  await expect(page.getByTestId('settings-overview-focus-target')).toBeFocused();

  await page.evaluate(() => window.__settingsOverviewE2E.actions.stars());
  await expect(popup.getByTestId('settings-wallet-balance')).toHaveText(/42/);
  await expect(popup.getByTestId('settings-wallet-history')).toBeVisible();
  await popup.getByTestId('settings-wallet-load-more').click();
  await expect(popup.locator('.settings-overview-transaction')).toHaveCount(2);
  await page.keyboard.press('Escape');

  await page.evaluate(() => window.__settingsOverviewE2E.actions.ton());
  await expect(popup.getByTestId('settings-wallet-balance')).toHaveText(/2\.5/);
  await page.setViewportSize({width: 360, height: 640});
  const popupBox = await popup.getByRole('dialog').boundingBox();
  expect(popupBox.width).toBeLessThanOrEqual(360);
  expect(popupBox.y + popupBox.height).toBe(640);
  await popup.getByRole('button', {name: 'Close'}).click();

  await page.evaluate(() => window.__settingsOverviewE2E.actions.sendGift());
  const search = popup.getByTestId('settings-gift-recipient-search');
  await expect(search).toBeFocused();
  await search.fill('casey');
  await popup.getByTestId('settings-gift-recipient-17').click();
  await popup.getByTestId('settings-gift-option-star-rose').click();
  await expect(popup.getByRole('dialog', {name: 'Send gift'})).toBeVisible();
  await popup.getByTestId('settings-gift-send').click();
  await expect(popup).toHaveCount(0);

  const state = await page.evaluate(() => window.__settingsOverviewE2E.getState());
  expect(state.events).toEqual([
    'external:https://t.me/premium',
    'history:stars:first',
    'history:stars:next',
    'history:ton:first',
    'search:',
    'search:casey',
    'send:rose:gift-form'
  ]);
  await page.evaluate(() => window.__settingsOverviewE2E.actions.premium());
  await expect(popup).toBeVisible();
  const disposed = await page.evaluate(() => window.__settingsOverviewE2E.destroy());
  expect(disposed).toBe(true);
  await expect(page.locator('.settings-overview-e2e-host')).toHaveCount(0);
  await expect(page.getByTestId('settings-overview-focus-target')).toHaveCount(0);
  await expect(popup).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
