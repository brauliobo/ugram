import {expect, test} from './fixtures';

test('keeps Vue app state reactive through auth and nested updates and cleans up', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountAppStateContractE2eHarness} = await import(modulePath);
    mountAppStateContractE2eHarness();
  }, '/src/vue/settings/appStateContractE2eHarness.js');

  await expect(page.getByTestId('app-state-auth')).toHaveText('authStateSignedOut');
  await expect(page.getByTestId('app-state-passcode')).toHaveText('disabled');
  await expect.poll(() => page.evaluate(() => window.__appStateContractE2E.getListenerCount())).toBe(1);
  await page.getByTestId('app-state-sign-in').click();
  await expect(page.getByTestId('app-state-auth')).toHaveText('authStateSignedIn');
  await page.evaluate(() => window.__appStateContractE2E.enablePasscode());
  await expect(page.getByTestId('app-state-passcode')).toHaveText('enabled');
  await page.evaluate(() => window.__appStateContractE2E.destroy());
  await expect(page.getByTestId('app-state-contract-harness')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
