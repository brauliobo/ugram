import {expect, test} from './fixtures';

test('migrates the seven 2FA/password Vue screens with deterministic validation and navigation', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountTwoFactorAuthE2E} = await import(modulePath);
    mountTwoFactorAuthE2E();
  }, '/src/vue/settings/twoFactorAuthE2eHarness.ts');

  await expect(page.locator('.two-factor-main-e2e-host [data-testid="two-factor-main"]')).toBeVisible();
  await expect(page.locator('.two-factor-main-enabled-e2e-host [data-testid="two-factor-main"]')).toBeVisible();
  await expect(page.getByTestId('two-factor-enter-password')).toHaveCount(2);
  await expect(page.getByTestId('two-factor-re-enter-password')).toBeVisible();
  await expect(page.getByTestId('two-factor-hint')).toBeVisible();
  await expect(page.getByTestId('two-factor-email')).toBeVisible();
  await expect(page.getByTestId('two-factor-email-confirmation')).toBeVisible();
  await expect(page.getByTestId('two-factor-set')).toBeVisible();

  await page.locator('.two-factor-main-e2e-host').getByTestId('two-factor-main-set').click();
  await expect.poll(() => page.evaluate(() => (window as any).__twoFactorAuthVueE2E.calls.some((call: any) => call.name === 'enter'))).toBe(true);

  const newPasswordHost = page.locator('.two-factor-enter-new-e2e-host');
  await newPasswordHost.getByTestId('two-factor-enter-password-input').fill('new-password');
  await newPasswordHost.getByTestId('two-factor-enter-password-continue').click();
  await expect.poll(() => page.evaluate(() => (window as any).__twoFactorAuthVueE2E.calls.some((call: any) => call.name === 're-enter'))).toBe(true);

  await page.getByTestId('two-factor-re-enter-password-input').fill('new-password');
  await page.getByTestId('two-factor-re-enter-password-continue').click();
  await expect.poll(() => page.evaluate(() => (window as any).__twoFactorAuthVueE2E.calls.some((call: any) => call.name === 'hint'))).toBe(true);

  await page.getByTestId('two-factor-hint-input').fill('different hint');
  await page.getByTestId('two-factor-hint-continue').click();
  await expect.poll(() => page.evaluate(() => (window as any).__twoFactorAuthVueE2E.calls.some((call: any) => call.name === 'email'))).toBe(true);

  await page.getByTestId('two-factor-email-input').fill('person@example.com');
  await page.getByTestId('two-factor-email-continue').click();
  await expect.poll(() => page.evaluate(() => (window as any).__twoFactorAuthVueE2E.calls.some((call: any) => call.name === 'set'))).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__twoFactorAuthVueE2E.updates)).toContainEqual({
    hint: 'hint',
    currentPassword: 'current-password',
    newPassword: 'new-password',
    email: 'person@example.com'
  });

  await page.getByTestId('two-factor-email-code-input').locator('input').fill('123456');
  await expect.poll(() => page.evaluate(() => (window as any).__twoFactorAuthVueE2E.calls.filter((call: any) => call.name === 'set').length)).toBeGreaterThan(1);

  const currentPasswordHost = page.locator('.two-factor-enter-current-e2e-host');
  await currentPasswordHost.getByTestId('two-factor-enter-password-input').fill('current-password');
  await currentPasswordHost.getByTestId('two-factor-enter-password-continue').click();
  await expect.poll(() => page.evaluate(() => (window as any).__twoFactorAuthVueE2E.calls.some((call: any) => call.name === 'remove-history'))).toBe(true);

  await page.locator('.two-factor-main-enabled-e2e-host').getByTestId('two-factor-main-disable').click();
  await expect.poll(() => page.evaluate(() => (window as any).__twoFactorAuthVueE2E.updates.some((update: any) => update.currentPassword === 'current-password'))).toBe(true);

  await page.getByTestId('two-factor-set-return').click();
  await expect.poll(() => page.evaluate(() => (window as any).__twoFactorAuthVueE2E.closed)).toBeGreaterThan(0);

  await page.evaluate(() => (window as any).__twoFactorAuthVueE2E.destroy());
  await expect(page.locator('[data-testid^="two-factor-"], .two-factor-main-e2e-host, .two-factor-main-enabled-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
