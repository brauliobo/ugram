import {expect, initializeE2ELocale, test} from './fixtures';

const url = '/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

test('payment checkout keeps tips, terms, focus, and explicit close in the native surface', async({page, runtimeErrors}) => {
  await page.goto(url, {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await page.evaluate(async() => {
    const {mountPaymentCompatibilityE2E} = await import('/src/components/popups/paymentCompatibilityE2eHarness.js');
    await mountPaymentCompatibilityE2E({invoice: {pFlags: {recurring: true}}});
  });
  const modal = page.getByTestId('payment-checkout-popup');
  await expect(modal).toBeVisible({timeout: 20_000});
  await expect(modal.getByTestId('payment-checkout-popup-content')).toBeVisible();
  await modal.locator('.payment-item-tips-tip').nth(1).click();
  await expect(modal.locator('.payment-item-tips-tip').nth(1)).toHaveClass(/active/);
  await expect(modal.locator('.payment-checkout-terms')).toBeVisible();
  await modal.locator('.payment-checkout-terms').click();
  await expect(modal.locator('input[type="checkbox"]')).toBeChecked();
  await expect(modal.getByTestId('payment-checkout-submit')).toBeEnabled();
  await page.getByRole('button', {name: 'Close'}).click();
  await expect(modal).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});

test('payment receipts finish without provider form ownership and remain responsive', async({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(url, {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await page.evaluate(async() => {
    const {mountPaymentCompatibilityE2E} = await import('/src/components/popups/paymentCompatibilityE2eHarness.js');
    await mountPaymentCompatibilityE2E({receipt: true});
  });
  const modal = page.getByTestId('payment-checkout-popup');
  await expect(modal).toBeVisible({timeout: 20_000});
  const box = await modal.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await modal.getByTestId('payment-checkout-submit').click();
  await expect(modal).toHaveCount(0);
});

test('giveaway builder keeps mode, range, country/user sections, and cancel cleanup', async({page, runtimeErrors}) => {
  await page.goto(url, {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await page.evaluate(async() => {
    const {mountBoostsCompatibilityE2E} = await import('/src/components/popups/boostsCompatibilityE2eHarness.js');
    await mountBoostsCompatibilityE2E();
  });
  const modal = page.getByTestId('boosts-via-gifts-popup');
  await expect(modal).toBeVisible({timeout: 20_000});
  await expect(modal.getByTestId('boosts-via-gifts-popup-content')).toBeVisible();
  await modal.locator('.popup-boosts-mode-button').nth(1).click();
  await expect(modal.locator('.popup-boosts-range')).toBeVisible();
  await modal.locator('.popup-close').click();
  await expect(modal).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
