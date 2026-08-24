import {expect, test} from './fixtures';

test('migrates group permissions with deterministic manager-backed controls', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountGroupPermissionsE2E} = await import(modulePath);
    mountGroupPermissionsE2E();
  }, '/src/vue/settings/groupPermissionsE2eHarness.ts');

  await expect(page.getByTestId('group-permissions-tab')).toHaveAttribute('data-ready', 'true');
  await page.getByTestId('group-permissions-send-plain').evaluate((input) => {
    (input as HTMLInputElement).click();
  });
  await page.getByTestId('group-permissions-paid-toggle').evaluate((input) => {
    (input as HTMLInputElement).click();
  });
  await page.getByTestId('group-permissions-slowmode-input').evaluate((input) => {
    (input as HTMLInputElement).value = '1';
    input.dispatchEvent(new Event('input', {bubbles: true}));
  });
  await expect(page.getByTestId('group-permissions-boosters')).toBeVisible();
  await page.getByTestId('group-permissions-boosters-toggle').evaluate((input) => {
    (input as HTMLInputElement).click();
  });
  await page.getByTestId('group-permissions-exception-add-button').click();
  await page.getByTestId('group-permissions-exception-row').click();
  await page.getByTestId('group-permissions-convert').click();
  await page.getByTestId('group-permissions-save').click();

  await expect.poll(() => page.evaluate(() => (window as any).__groupPermissionsVueE2E.rightsCalls)).toBe(1);
  await expect.poll(() => page.evaluate(() => (window as any).__groupPermissionsVueE2E.paidCalls)).toEqual([1]);
  await expect.poll(() => page.evaluate(() => (window as any).__groupPermissionsVueE2E.slowModeCalls)).toEqual([5]);
  await expect.poll(() => page.evaluate(() => (window as any).__groupPermissionsVueE2E.boosterCalls)).toEqual([undefined]);
  await expect.poll(() => page.evaluate(() => (window as any).__groupPermissionsVueE2E.exceptionOpens)).toBe(1);
  await expect.poll(() => page.evaluate(() => (window as any).__groupPermissionsVueE2E.conversionCalls)).toBe(1);

  await page.evaluate(() => (window as any).__groupPermissionsVueE2E.destroy());
  await expect(page.locator('.group-permissions-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
