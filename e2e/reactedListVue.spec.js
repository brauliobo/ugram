import {expect, initializeE2ELocale, test} from './fixtures';

async function mount(page) {
  await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {
    waitUntil: 'domcontentloaded'
  });
  await initializeE2ELocale(page);
  await page.evaluate(async(modulePath) => {
    const {mountReactedListE2E} = await import(modulePath);
    mountReactedListE2E();
  }, '/src/components/popups/reactedListE2eHarness.js');
}

test('supports keyboard tabs, Escape, backdrop close, focus trapping and restoration', async({page, runtimeErrors}) => {
  await mount(page);
  const launcher = page.getByTestId('reacted-list-launcher');
  await launcher.focus();
  await page.evaluate(() => window.__reactedListE2E.show());
  const popup = page.getByTestId('fixture-reacted');
  await expect(popup).toHaveAttribute('role', 'dialog');
  await expect(popup).toHaveAttribute('aria-labelledby', 'fixture-reacted-title');
  await expect(page.getByTestId('reacted-list-close')).toBeFocused();
  const readTab = popup.getByRole('tab', {name: /Read 1/});
  await readTab.focus();
  await readTab.press('ArrowRight');
  await expect(popup.getByRole('tab', {name: /Reactions 5/})).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(popup).toBeHidden();
  await expect(popup).toHaveCount(0);
  await expect(launcher).toBeFocused();

  await page.evaluate(() => window.__reactedListE2E.show());
  const overlay = page.getByTestId('fixture-reacted-overlay');
  await overlay.click({position: {x: 2, y: 2}});
  await expect(page.getByTestId('fixture-reacted')).toBeHidden();
  expect(runtimeErrors).toEqual([]);
});

test('loads reaction filters, paginates, deduplicates, and navigates to a peer', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__reactedListE2E.show());
  const popup = page.getByTestId('fixture-reacted');
  await popup.getByRole('tab', {name: /Reactions 5/}).click();
  await expect(popup.getByTestId('reacted-list-peer-11')).toHaveCount(1);
  await page.evaluate(() => window.__reactedListE2E.loadMore());
  await expect(popup.getByTestId('reacted-list-peer-12')).toHaveCount(1);
  await expect(popup.getByTestId('reacted-list-peer-13')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.__reactedListE2E.calls.filter((call) => call === 'load:all:first').length)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__reactedListE2E.calls.filter((call) => call === 'load:all:page-2').length)).toBe(1);
  const mediaLoads = await page.evaluate(() => window.__reactedListE2E.mediaLoads);
  expect(new Set(mediaLoads).size).toBe(mediaLoads.length);
  expect(await page.evaluate(() => window.__reactedListE2E.calls.filter((call) => call === 'document:emoji:🔥').length)).toBe(1);
  expect(await page.evaluate(() => window.__reactedListE2E.calls.filter((call) => call === 'document:custom:42').length)).toBe(1);
  await popup.getByTestId('reacted-list-peer-13').click();
  await expect.poll(() => page.evaluate(() => window.__reactedListE2E.calls)).toContain('peer:13');
  await expect(popup).toBeHidden();

  await page.evaluate(() => window.__reactedListE2E.showFiltered());
  const filtered = page.getByTestId('fixture-reacted');
  await expect(filtered.getByRole('tab', {name: /Reactions 2/})).toHaveAttribute('aria-selected', 'true');
  await expect(filtered.getByTestId('reacted-list-peer-12')).toHaveCount(1);
  await expect(filtered.getByTestId('reacted-list-peer-11')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});

test('keeps initialization, list errors, and empty results recoverable', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => {
    window.__reactedListE2E.failInit();
    window.__reactedListE2E.show();
  });
  let popup = page.getByTestId('fixture-reacted');
  await expect(popup.getByRole('alert')).toBeVisible();
  await popup.getByRole('button', {name: 'Retry'}).click();
  await expect(popup.getByRole('tab', {name: /Read 1/})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(popup).toBeHidden();
  await expect(popup).toHaveCount(0);

  await page.evaluate(() => {
    window.__reactedListE2E.failList();
    window.__reactedListE2E.show();
  });
  popup = page.getByTestId('fixture-reacted');
  await expect(popup.getByRole('alert')).toBeVisible();
  await popup.getByRole('button', {name: 'Retry'}).click();
  await expect(popup.getByTestId('reacted-list-peer-14')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(popup).toBeHidden();
  await expect(popup).toHaveCount(0);

  await page.evaluate(() => window.__reactedListE2E.show({empty: true}));
  await expect(page.getByTestId('fixture-reacted')).toContainText('No reactions');
  expect(runtimeErrors).toEqual([]);
});

test('mirrors tab direction and row geometry in RTL', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__reactedListE2E.show({rtl: true}));
  const popup = page.getByTestId('fixture-reacted');
  await expect(popup).toHaveAttribute('dir', 'rtl');
  const read = await popup.getByRole('tab', {name: /Read 1/}).boundingBox();
  const all = await popup.getByRole('tab', {name: /Reactions 5/}).boundingBox();
  expect(read.x).toBeGreaterThan(all.x);
  await popup.getByRole('tab', {name: /Read 1/}).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(popup.getByRole('tab', {name: /Reactions 5/})).toHaveAttribute('aria-selected', 'true');
  expect(runtimeErrors).toEqual([]);
});

for(const viewport of [{name: 'phone', width: 390, height: 844}, {name: 'tablet', width: 820, height: 1180}]) {
  test(`keeps the dialog inside the ${viewport.name} viewport`, async({page, runtimeErrors}) => {
    await page.setViewportSize(viewport);
    await mount(page);
    await page.evaluate(() => window.__reactedListE2E.show());
    const box = await page.getByTestId('fixture-reacted').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    expect(runtimeErrors).toEqual([]);
  });
}
