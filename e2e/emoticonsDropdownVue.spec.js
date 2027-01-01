import {expect, test} from './fixtures';

async function mount(page) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountEmoticonsDropdownE2E} = await import(modulePath);
    mountEmoticonsDropdownE2E();
  }, '/src/components/emoticonsDropdown/emoticonsDropdownE2eHarness.js');
}

test('switches, persists, and reselects tabs while enforcing send rights', async({page, runtimeErrors}) => {
  await mount(page);
  await page.getByTestId('emoticons-tab-stickers').click();
  await expect(page.getByTestId('emoticons-tab-stickers')).toHaveClass(/active/);
  await page.evaluate(() => window.__emoticonsDropdownE2E.setPanelScroll(1, 80));
  await page.getByTestId('emoticons-tab-stickers').click();
  await expect.poll(() => page.evaluate(() => window.__emoticonsDropdownE2E.calls)).toContain('reselect:1');

  await page.getByTestId('emoticons-tab-emoji').click();
  await page.evaluate(() => window.__emoticonsDropdownE2E.deny('send_gifs'));
  await page.getByTestId('emoticons-tab-gifs').click();
  await expect(page.getByTestId('emoticons-tab-emoji')).toHaveClass(/active/);
  await expect.poll(() => page.evaluate(() => window.__emoticonsDropdownE2E.calls)).toContain('denied:send_gifs');
  expect(runtimeErrors).toEqual([]);
});

test('routes search and delete and preserves lifecycle focus and overlay state', async({page, runtimeErrors}) => {
  await mount(page);
  const composer = page.getByTestId('emoticons-composer');
  await composer.focus();
  await page.evaluate(() => window.__emoticonsDropdownE2E.open());
  await expect(page.getByTestId('emoticons-dropdown')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__emoticonsDropdownE2E.savedFocusTestId)).toBe('emoticons-composer');
  await expect(page.locator('.emoticons-dropdown-e2e-host')).toHaveAttribute('data-overlay-active', 'true');

  await page.getByTestId('emoticons-delete').click();
  await expect(composer).toHaveValue('hello');
  await page.getByTestId('emoticons-tab-stickers').click();
  await page.getByTestId('emoticons-search').dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => window.__emoticonsDropdownE2E.calls)).toContain('search:1');
  await expect.poll(() => page.evaluate(() => window.__emoticonsDropdownE2E.activeSearchRoute)).toBe('stickers');
  await page.getByTestId('emoticons-search').dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => window.__emoticonsDropdownE2E.routeCreated.stickers)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__emoticonsDropdownE2E.routeFocused.stickers)).toBe(2);
  await page.getByTestId('emoticons-tab-gifs').dispatchEvent('click');
  await page.getByTestId('emoticons-search').dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => window.__emoticonsDropdownE2E.activeSearchRoute)).toBe('gifs');
  await page.getByTestId('emoticons-tab-stickers').dispatchEvent('click');
  await page.getByTestId('emoticons-search').dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => window.__emoticonsDropdownE2E.activeSearchRoute)).toBe('stickers');
  await expect.poll(() => page.evaluate(() => window.__emoticonsDropdownE2E.routeCreated)).toEqual({gifs: 1, stickers: 1});

  await page.evaluate(() => window.__emoticonsDropdownE2E.close());
  await expect(page.getByTestId('emoticons-dropdown')).toBeHidden();
  await expect(page.locator('.emoticons-dropdown-e2e-host')).toHaveAttribute('data-overlay-active', 'false');
  expect(runtimeErrors).toEqual([]);
});

test('mirrors shell actions in RTL', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => {
    window.__emoticonsDropdownE2E.setRtl(true);
    document.querySelector('[data-testid="emoticons-search"]').classList.remove('hide');
    document.querySelector('[data-testid="emoticons-delete"]').classList.remove('hide');
  });
  const search = await page.getByTestId('emoticons-search').boundingBox();
  const deletion = await page.getByTestId('emoticons-delete').boundingBox();
  expect(search.x).toBeGreaterThan(deletion.x);
  expect(runtimeErrors).toEqual([]);
});

test('renders picker content, searches groups, updates recents, sends, and cleans up', async({page, runtimeErrors}) => {
  await mount(page);
  const emojiPanel = page.getByTestId('emoticons-panel-emoji');
  await expect(emojiPanel.locator('.super-emoji')).toHaveCount(2);
  await emojiPanel.getByRole('button', {name: 'cat animal'}).click();
  await expect(emojiPanel.locator('[data-category="recent"] .super-emoji').first()).toHaveAttribute('data-emoji', '🐱');

  await page.getByTestId('emoticons-tab-stickers').click();
  const stickersPanel = page.getByTestId('emoticons-panel-stickers');
  const stickerSearch = page.getByTestId('emoticons-inline-search-stickers');
  await stickerSearch.fill('party');
  await expect(stickersPanel.getByRole('button', {name: 'cat animal'})).toBeHidden();
  await page.getByTestId('emoticons-group-stickers-animals').dispatchEvent('click');
  await expect(stickersPanel.getByRole('button', {name: 'cat animal'})).toBeVisible();
  await expect(stickersPanel.getByRole('button', {name: 'party'})).toBeHidden();
  await page.getByTestId('emoticons-group-stickers-all').dispatchEvent('click');
  await expect(stickerSearch).toBeFocused();
  await stickersPanel.getByRole('button', {name: 'party'}).dispatchEvent('click');

  await page.getByTestId('emoticons-tab-gifs').click();
  await page.getByTestId('emoticons-panel-gifs').getByRole('button', {name: 'gif-cat'}).dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => window.__emoticonsDropdownE2E.calls)).toEqual(expect.arrayContaining([
    'send:emoji:🐱',
    'send:sticker:sticker-party',
    'send:gif:gif-cat'
  ]));
  expect(await page.evaluate(() => window.__emoticonsDropdownE2E.cleanupCount)).toBeGreaterThan(0);
  await page.evaluate(() => window.__emoticonsDropdownE2E.destroy());
  await expect(page.locator('.emoticons-dropdown-e2e-host')).toHaveCount(0);
  expect(await page.evaluate(() => window.__emoticonsDropdownLastCleanup)).toBe(0);
  expect(runtimeErrors).toEqual([]);
});

for(const viewport of [{name: 'phone', width: 390, height: 844}, {name: 'tablet', width: 820, height: 1180}]) {
  test(`keeps the dropdown inside ${viewport.name} geometry`, async({page, runtimeErrors}) => {
    await page.setViewportSize(viewport);
    await mount(page);
    const box = await page.getByTestId('emoticons-dropdown').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    expect(runtimeErrors).toEqual([]);
  });
}
