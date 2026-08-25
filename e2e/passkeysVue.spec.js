import {expect, test} from './fixtures';

test('manages passkeys through a logged-out fake manager and cleans up', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountPasskeysE2E} = await import(modulePath);
    mountPasskeysE2E();
  }, '/src/vue/settings/passkeysE2eHarness.js');
  await expect(page.getByTestId('passkey-row-laptop')).toBeVisible();
  await page.getByTestId('passkey-create').click();
  await expect(page.getByTestId('passkey-row-phone')).toBeVisible();
  await page.getByTestId('passkey-row-laptop').click();
  await expect(page.getByTestId('passkey-row-laptop')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__passkeysVueE2E.calls)).toEqual([
    'load', 'init', 'credential', 'register', 'delete:laptop'
  ]);
  await page.evaluate(() => window.__passkeysVueE2E.destroy());
  await expect(page.locator('.passkeys-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
