import {expect, test} from './fixtures';

test('activates every Privacy-owned age, email, and passkey flow', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountPrivacyFeatureFlowsE2E} = await import(modulePath);
    mountPrivacyFeatureFlowsE2E();
  }, '/src/vue/settings/privacyFeatureFlowsE2eHarness.js');

  await page.getByTestId('age-verification-action').click();
  await page.getByTestId('login-email-input').fill('person@example.com');
  await page.getByTestId('login-email-continue').click();
  await page.getByTestId('login-email-code').locator('input').fill('123456');
  await page.getByTestId('passkey-feature-create').click();

  await expect.poll(() => page.evaluate(() => window.__privacyFeatureFlowsVueE2E.calls)).toEqual([
    'age:verify',
    'email:send:person@example.com',
    'email:code',
    'email:verify:123456',
    'email:finish:false',
    'passkey:register',
    'passkey:created:fixture',
    'passkey:close'
  ]);
  await page.evaluate(() => window.__privacyFeatureFlowsVueE2E.destroy());
  await expect(page.locator('[class^="privacy-feature-"]')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
