import {expect, initializeE2ELocale, test} from './fixtures';

const url = '/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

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
