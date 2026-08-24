import {expect, test} from './fixtures';

test('keeps Vue app settings reactive and releases its subscription on unmount', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountAppSettingsContractE2eHarness} = await import(modulePath);
    mountAppSettingsContractE2eHarness();
  }, '/src/vue/settings/appSettingsContractE2eHarness.js');

  const theme = page.getByTestId('app-settings-theme');
  await expect(theme).toHaveText('day');
  await expect.poll(() => page.evaluate(() => window.__appSettingsContractE2E.getListenerCount())).toBe(1);
  await page.getByTestId('app-settings-set-night').click();
  await expect(theme).toHaveText('night');
  await page.evaluate(() => window.__appSettingsContractE2E.emitTheme('tinted'));
  await expect(theme).toHaveText('tinted');
  await page.evaluate(() => window.__appSettingsContractE2E.destroy());
  await expect(page.getByTestId('app-settings-contract-harness')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
