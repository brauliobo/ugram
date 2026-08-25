import {expect, initializeE2ELocale, test} from './fixtures';

async function mount(page) {
  await page.evaluate(async(modulePath) => {
    const {mountSidebarAuxiliaryE2E} = await import(modulePath);
    mountSidebarAuxiliaryE2E();
  }, '/src/components/sidebarLeft/sidebarAuxiliaryE2eHarness.js');
}

test('renders birthday actions and paginated global-post results responsively', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await mount(page);

  const birthday = page.locator('.birthday-suggestion');
  await expect(birthday).toBeVisible();
  await birthday.click();
  await expect.poll(() => page.evaluate(() => window.__sidebarAuxiliaryVueE2E.birthdayOpens)).toBe(1);
  await birthday.locator('.birthday-suggestion-close').click();
  await expect.poll(() => page.evaluate(() => window.__sidebarAuxiliaryVueE2E.birthdayDismissals)).toBe(1);

  await page.evaluate(() => window.__sidebarAuxiliaryVueE2E.setQuery('official client'));
  await expect(page.locator('.global-post-result')).toHaveCount(30);
  await expect(page.locator('.global-post-result').first()).toContainText('official client');
  await page.locator('.global-post-result').first().click();
  await expect.poll(() => page.evaluate(() => window.__sidebarAuxiliaryVueE2E.openedResults)).toEqual([1]);
  await page.evaluate(() => window.__sidebarAuxiliaryVueE2E.loadMore());
  await expect(page.locator('.global-post-result')).toHaveCount(32);
  await expect.poll(() => page.evaluate(() => window.__sidebarAuxiliaryVueE2E.requests)).toEqual([
    {nextRate: 0, offsetId: 0, offsetPeerId: 0, query: 'official client'},
    {nextRate: 1, offsetId: 30, offsetPeerId: 130, query: 'official client'}
  ]);
  expect(await page.evaluate(() => window.__sidebarAuxiliaryVueE2E.listBindings)).toBe(1);

  for(const width of [390, 820, 1280]) {
    await page.setViewportSize({width, height: 720});
    expect(await page.locator('.sidebar-auxiliary-e2e-host').evaluate(
      (element) => element.scrollWidth <= element.clientWidth
    )).toBe(true);
  }
  expect(runtimeErrors).toEqual([]);
});

test('cleans repeated mounts without duplicate listeners or stale content', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await mount(page);
  await page.evaluate(() => window.__sidebarAuxiliaryVueE2E.setQuery('first mount'));
  await expect(page.locator('.global-post-result')).toHaveCount(30);
  await page.evaluate(() => window.__sidebarAuxiliaryVueE2E.destroy());
  await expect(page.locator('.sidebar-auxiliary-e2e-host')).toHaveCount(0);

  await mount(page);
  await page.evaluate(() => window.__sidebarAuxiliaryVueE2E.setQuery('second mount'));
  await expect(page.locator('.global-post-result')).toHaveCount(30);
  await expect(page.locator('.global-post-result').first()).toContainText('second mount');
  expect(await page.evaluate(() => window.__sidebarAuxiliaryVueE2E.listBindings)).toBe(1);
  await page.evaluate(() => window.__sidebarAuxiliaryVueE2E.destroy());
  await expect(page.locator('.sidebar-auxiliary-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
