import {expect, test} from './fixtures';

test('mounts privacy messages settings, edits paid exceptions, saves manager rules, and cleans up', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountPrivacyMessagesE2E} = await import(modulePath);
    mountPrivacyMessagesE2E();
  }, '/src/vue/settings/privacyMessagesE2eHarness.ts');

  await expect(page.getByTestId('privacy-tab-messages')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('privacy-messages-option-paid')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('privacy-messages-paid')).toBeVisible();
  await expect(page.getByTestId('privacy-messages-stars-value')).toContainText('250');

  await page.getByTestId('privacy-messages-open-exceptions').click();
  await expect.poll(() => page.evaluate(() => (window as any).__privacyMessagesVueE2E.exceptionPickerCalls)).toBe(1);
  await expect.poll(() => page.evaluate(() => (window as any).__privacyMessagesVueE2E.selectedPeerCount)).toBe(1);

  await page.getByTestId('privacy-messages-stars-input').evaluate((element) => {
    const input = element as HTMLInputElement;
    input.value = '50';
    input.dispatchEvent(new Event('input', {bubbles: true}));
  });
  await expect(page.getByTestId('privacy-messages-stars-value')).not.toContainText('250');
  await page.getByTestId('privacy-messages-save').click();

  await expect.poll(() => page.evaluate(() => (window as any).__privacyMessagesVueE2E.closed)).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__privacyMessagesVueE2E.savedGlobalStars)).toBeGreaterThan(250);
  await expect.poll(() => page.evaluate(() => (window as any).__privacyMessagesVueE2E.savedRuleKinds)).toEqual([
    'inputPrivacyValueAllowContacts',
    'inputPrivacyValueAllowUsers'
  ]);
  await expect.poll(() => page.evaluate(() => (window as any).__privacyMessagesVueE2E.savedUserIds)).toEqual([11]);

  await page.evaluate(() => (window as any).__privacyMessagesVueE2E.destroy());
  await expect(page.locator('.privacy-messages-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
