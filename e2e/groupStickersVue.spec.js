import {expect, test} from './fixtures';

test('migrates group sticker and emoji pack modes without account state', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountGroupStickersE2E} = await import(modulePath);
    mountGroupStickersE2E();
  }, '/src/vue/settings/groupStickersE2eHarness.js');
  const stickers = page.locator('.group-stickers-e2e-stickers');
  const emoji = page.locator('.group-stickers-e2e-emoji');
  await expect(stickers.getByTestId('group-stickers-tab')).toHaveAttribute('data-ready', 'true');
  await expect(emoji.getByTestId('group-stickers-tab')).toHaveAttribute('data-ready', 'true');
  await expect(stickers.locator('[data-media-state="ready"]')).toHaveCount(3);
  await expect(emoji.locator('[data-media-state="ready"]')).toHaveCount(3);
  await stickers.getByTestId('group-stickers-search').fill('https://t.me/addstickers/search_animals');
  await expect(stickers.getByTestId('group-stickers-search-result')).toHaveAttribute('data-sticker-set', '2');
  await expect(stickers.getByTestId('group-stickers-apply-search')).toBeVisible();
  await stickers.getByTestId('group-stickers-apply-search').click();
  await emoji.getByTestId('group-stickers-own-5').press('Enter');
  await expect.poll(() => page.evaluate(() => {
    const state = window.__groupStickersVueE2E;
    return [state.stickersApplied, state.emojiApplied, state.botOpenCalls];
  })).toEqual([true, true, 0]);
  await stickers.getByTestId('group-stickers-search-result').click();
  await expect(page.getByTestId('sticker-set-preview')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('sticker-set-preview')).toHaveCount(0);
  await page.evaluate(() => window.__groupStickersVueE2E.destroy());
  await expect(page.locator('.group-stickers-e2e-root')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__groupStickersVueCleanup)).toBeGreaterThan(0);
  expect(runtimeErrors).toEqual([]);
});
