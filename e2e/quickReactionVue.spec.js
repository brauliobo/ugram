import {expect, test} from './fixtures';

test('quick reaction filters inactive choices, persists selection, rolls back errors, and cleans up', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountQuickReactionE2E} = await import(modulePath);
    mountQuickReactionE2E();
  }, '/src/vue/settings/quickReactionE2eHarness.js');

  const tab = page.getByTestId('quick-reaction-settings');
  await expect(tab).toBeVisible();
  await expect(tab).toHaveAttribute('aria-busy', 'false');
  const options = page.getByTestId('quick-reaction-option');
  await expect(options).toHaveCount(3);
  await expect(page.getByLabel('Like')).toBeChecked();
  await expect(page.getByText('Inactive')).toHaveCount(0);

  await options.filter({hasText: 'Heart'}).click();
  await expect(page.getByLabel('Heart')).toBeChecked();
  await expect.poll(() => page.evaluate(() => window.__quickReactionVueE2E.saves)).toEqual(['❤️']);

  await page.evaluate(() => window.__quickReactionVueE2E.failNextSave());
  await options.filter({hasText: 'Fire'}).click();
  await expect.poll(() => page.evaluate(() => window.__quickReactionVueE2E.errors)).toBe(1);
  await expect(page.getByLabel('Heart')).toBeChecked();
  await page.evaluate(() => window.__quickReactionVueE2E.setAuthoritative('🔥'));
  await expect(page.getByLabel('Fire')).toBeChecked();

  const geometry = await tab.evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    width: element.getBoundingClientRect().width
  }));
  expect(geometry.scrollWidth).toBeLessThanOrEqual(Math.ceil(geometry.width));
  await page.evaluate(() => window.__quickReactionVueE2E.destroy());
  await expect(page.locator('.quick-reaction-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
