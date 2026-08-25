import {expect, test} from './fixtures';

test('keeps sticker settings actions, updates, preview, and cleanup deterministic', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountStickersAndEmojiE2E} = await import(modulePath);
    mountStickersAndEmojiE2E();
  }, '/src/vue/settings/stickersAndEmojiE2eHarness.js');

  const root = page.getByTestId('stickers-emoji-settings');
  await expect(root).toBeVisible();
  await expect(root).toHaveAttribute('dir', /^(ltr|rtl)$/);
  await expect(page.getByTestId('stickers-installed-set-11')).toBeVisible();
  await expect(page.locator('[data-media-state="ready"]')).toHaveCount(3);

  for(const testId of ['stickers-loop', 'stickers-emoji-prediction', 'stickers-big-emoji', 'stickers-dynamic-pack-order']) {
    await page.getByTestId(testId).evaluate((element) => {
      element.checked = !element.checked;
      element.dispatchEvent(new Event('change', {bubbles: true}));
    });
  }
  await expect.poll(() => page.evaluate(() => window.__stickersAndEmojiVueE2E.settingWrites.length)).toBe(4);

  await page.getByTestId('stickers-suggestion').click();
  await page.locator('.btn-menu.active .btn-menu-item').filter({hasText: 'My Sets'}).click();
  await expect(page.getByTestId('stickers-suggestion')).toContainText('My Sets');

  await page.getByTestId('stickers-quick-reaction').click();
  await expect.poll(() => page.evaluate(() => window.__stickersAndEmojiVueE2E.quickReactionCalls)).toBe(1);

  await page.getByTestId('stickers-installed-set-11').click();
  await expect(page.getByTestId('sticker-set-preview')).toBeVisible();
  await page.setViewportSize({width: 390, height: 844});
  await expect.poll(() => page.getByTestId('sticker-set-preview').evaluate((element) => ({
    align: getComputedStyle(element.parentElement).alignItems,
    bottomRadius: getComputedStyle(element).borderBottomRightRadius
  }))).toEqual({align: 'end', bottomRadius: '0px'});
  await page.setViewportSize({width: 820, height: 1180});
  await expect.poll(() => page.getByTestId('sticker-set-preview').evaluate((element) => ({
    align: getComputedStyle(element.parentElement).alignItems,
    bottomRadius: getComputedStyle(element).borderBottomRightRadius
  }))).toEqual({align: 'center', bottomRadius: '12px'});
  await page.getByTestId('sticker-set-preview-toggle').click();
  await expect(page.getByTestId('stickers-installed-set-11')).toHaveCount(0);
  await page.getByTestId('sticker-set-preview-close').click();

  await page.evaluate(() => window.__stickersAndEmojiVueE2E.installFirst());
  await expect(page.getByTestId('stickers-installed-set-11')).toBeVisible();
  await page.evaluate(() => window.__stickersAndEmojiVueE2E.reverseOrder());
  await expect(page.locator('[data-testid^="stickers-installed-set-"]').first()).toHaveAttribute('data-id', '12');

  const cleanup = await page.evaluate(() => {
    window.__stickersAndEmojiVueE2E.destroy();
    return window.__stickersAndEmojiVueCleanup;
  });
  await expect(page.locator('.stickers-and-emoji-e2e-host')).toHaveCount(0);
  expect(cleanup.listeners).toBe(0);
  expect(cleanup.mediaDisposals).toBeGreaterThan(0);
  expect(runtimeErrors).toEqual([]);
});
