import {expect, test} from './fixtures';

async function mount(page, options) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async({modulePath, options}) => {
    const {mountGroupPermissionsE2E} = await import(modulePath);
    mountGroupPermissionsE2E(options);
  }, {modulePath: '/src/vue/settings/groupPermissionsE2eHarness.js', options});
}

test('owns every group-permissions action with native Vue controls', async({page, runtimeErrors}) => {
  await mount(page);
  const tab = page.getByTestId('group-permissions-tab');
  await expect(tab).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('group-permissions-exception-row')).toContainText('Ada');

  await page.getByTestId('group-permissions-field-send_plain').getByRole('checkbox').evaluate((input) => input.click());
  await page.getByTestId('group-permissions-paid-toggle').evaluate((input) => input.click());
  await page.getByTestId('group-permissions-paid-range').evaluate((input) => {
    input.value = '2';
    input.dispatchEvent(new Event('input', {bubbles: true}));
  });
  await page.getByTestId('group-permissions-slowmode-input').evaluate((input) => {
    input.value = '1';
    input.dispatchEvent(new Event('input', {bubbles: true}));
  });
  await expect(page.getByTestId('group-permissions-boosters')).toBeVisible();
  await page.getByTestId('group-permissions-boosters-toggle').evaluate((input) => input.click());
  await page.getByTestId('group-permissions-booster-range').evaluate((input) => {
    input.value = '1';
    input.dispatchEvent(new Event('input', {bubbles: true}));
  });

  await page.getByTestId('group-permissions-exception-add-button').click();
  await page.getByTestId('group-permissions-exception-row').click();
  await page.getByTestId('group-permissions-convert').click();
  await page.evaluate(() => window.__groupPermissionsVueE2E.migrate(10, 11));
  await expect(tab).toHaveAttribute('data-chat-id', '11');
  await expect(page.getByTestId('group-permissions-exception-row')).toContainText('Lin');

  await page.getByTestId('group-permissions-save').click();
  await expect.poll(() => page.evaluate(() => window.__groupPermissionsVueE2E.rightsCalls.length)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__groupPermissionsVueE2E.paidCalls)).not.toEqual([]);
  await expect.poll(() => page.evaluate(() => window.__groupPermissionsVueE2E.slowModeCalls)).toEqual([5]);
  await expect.poll(() => page.evaluate(() => window.__groupPermissionsVueE2E.boosterCalls)).toEqual([2]);
  await expect.poll(() => page.evaluate(() => window.__groupPermissionsVueE2E.exceptionOpens)).toEqual([[10, 21], [10, 21]]);
  await expect.poll(() => page.evaluate(() => window.__groupPermissionsVueE2E.pickerCalls)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__groupPermissionsVueE2E.conversionCalls)).toEqual([10]);
  await expect.poll(() => page.evaluate(() => window.__groupPermissionsVueE2E.closeCalls)).toBe(1);
  await page.evaluate(() => window.__groupPermissionsVueE2E.destroy());
  await expect(page.locator('.group-permissions-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});

test('shows recoverable loading errors and fits phone and tablet widths', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 390, height: 844});
  await mount(page, {failLoad: true});
  await expect(page.getByTestId('group-permissions-load-error')).toContainText('Group unavailable');
  await page.evaluate(() => window.__groupPermissionsVueE2E.allowLoad());
  await page.getByTestId('group-permissions-retry').click();
  await expect(page.getByTestId('group-permissions-tab')).toHaveAttribute('data-ready', 'true');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await page.setViewportSize({width: 820, height: 1180});
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.evaluate(() => window.__groupPermissionsVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});
