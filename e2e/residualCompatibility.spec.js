import {expect, initializeE2ELocale, test} from './fixtures';

async function mount(page) {
  await page.evaluate(async() => {
    const {mountResidualCompatibilityE2E} = await import('/src/components/residualCompatibilityE2eHarness.js');
    mountResidualCompatibilityE2E();
  });
}

test('keeps residual custom elements live and disposable in Chromium', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await mount(page);

  const menu = page.getByTestId('residual-chat-type-menu');
  const placeholder = page.getByTestId('residual-empty-search-placeholder');
  await expect(menu).toContainText('All Chats');
  await expect(placeholder).toBeVisible();
  await page.evaluate(() => window.__residualCompatibilityE2E.select('channels'));
  await expect(menu).toContainText('Channels');
  await placeholder.locator('button').click();
  await expect.poll(() => page.evaluate(() => window.__residualCompatibilityE2E.state.allChats)).toBe(1);
  await page.evaluate(() => window.__residualCompatibilityE2E.destroy());
  await expect(page.locator('.residual-compatibility-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
