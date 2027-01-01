import {expect, test} from './fixtures';

test('searches, paginates, and opens keyboard-selected messages natively', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountPrivateSearchE2E} = await import(modulePath);
    mountPrivateSearchE2E();
  }, '/src/vue/settings/privateSearchE2eHarness.js');
  await expect(page.getByTestId('private-search-input')).toHaveValue('invoice');
  await expect(page.getByTestId('private-search-result-40')).toBeVisible();
  await page.getByTestId('private-search-input').press('ArrowDown');
  await page.getByTestId('private-search-input').press('Enter');
  await expect.poll(() => page.evaluate(() => window.__privateSearchVueE2E.opened)).toEqual([
    {mid: 40, peerId: 31, query: 'invoice'}
  ]);
  await page.getByTestId('private-search-input').fill('contract');
  await expect(page.getByTestId('private-search-result-40')).toContainText('contract result 40');
  await page.locator('.private-search-scroll').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    element.dispatchEvent(new Event('scroll'));
  });
  await expect(page.getByTestId('private-search-result-18')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__privateSearchVueE2E.searches.at(-1).offsetId)).toBe(21);
  await page.getByTestId('private-search-date').click();
  await expect.poll(() => page.evaluate(() => window.__privateSearchVueE2E.datePicked)).toBe(true);
  await page.evaluate(() => window.__privateSearchVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});

for(const viewport of [
  {name: 'phone', width: 390, height: 844},
  {name: 'tablet', width: 820, height: 1180}
]) {
  test(`keeps private search accessible in RTL on ${viewport.name}`, async({page, runtimeErrors}) => {
    await page.setViewportSize({width: viewport.width, height: viewport.height});
    await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
    await page.evaluate(async(modulePath) => {
      document.documentElement.dir = 'rtl';
      const {mountPrivateSearchE2E} = await import(modulePath);
      mountPrivateSearchE2E();
    }, '/src/vue/settings/privateSearchE2eHarness.js');
    const input = page.getByTestId('private-search-input');
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('aria-controls', 'private-search-results');
    const hostBox = await page.locator('.private-search-e2e-host').boundingBox();
    const resultBox = await page.getByTestId('private-search-result-40').boundingBox();
    expect(resultBox.x).toBeGreaterThanOrEqual(hostBox.x);
    expect(resultBox.x + resultBox.width).toBeLessThanOrEqual(hostBox.x + hostBox.width + 1);
    await page.evaluate(() => {
      window.__privateSearchVueE2E.destroy();
      document.documentElement.dir = '';
    });
    expect(runtimeErrors).toEqual([]);
  });
}
