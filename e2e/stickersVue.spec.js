import {expect, test} from './fixtures';

test('migrates sticker search, installation, rendering, and send behavior', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountStickersE2E} = await import(modulePath);
    mountStickersE2E();
  }, '/src/vue/settings/stickersE2eHarness.js');
  await expect(page.getByTestId('stickers-tab')).toBeVisible();
  await expect(page.getByTestId('stickers-search')).toBeFocused();
  await expect(page.getByTestId('stickers-tab')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByTestId('stickers-search')).toHaveAttribute('aria-label');
  await expect(page.getByTestId('sticker-set-install-31')).toBeVisible();
  await expect(page.getByTestId('sticker-31-601').locator('[data-media-state="ready"]')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.__stickersVueE2E.sidebarOpenCalls)).toBe(1);
  await page.getByTestId('sticker-set-install-31').click();
  await expect.poll(() => page.evaluate(() => window.__stickersVueE2E.installed)).toBe(true);
  await page.getByTestId('stickers-search').fill('Animals');
  await expect(page.getByTestId('sticker-set-install-31')).toBeVisible();
  await page.getByTestId('sticker-31-601').dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => window.__stickersVueE2E.sentDocumentIds)).toEqual(['601']);
  await expect.poll(() => page.evaluate(() => window.__stickersVueE2E.sidebarCloseCalls)).toBe(1);
  await page.getByTestId('sticker-set-preview-31').click();
  await expect(page.getByTestId('sticker-set-preview')).toBeVisible();
  await expect(page.getByTestId('sticker-set-preview-close')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('sticker-set-preview')).toHaveCount(0);
  await page.evaluate(() => window.__stickersVueE2E.destroy());
  await expect(page.locator('.stickers-e2e-host')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__stickersVueCleanup)).toBeGreaterThan(0);
  expect(runtimeErrors).toEqual([]);
});
