import {expect, initializeE2ELocale, test} from './fixtures';

async function mount(page) {
  await page.evaluate(async() => {
    const {mountSidebarCompatibilityE2E} = await import('/src/components/sidebarLeft/sidebarCompatibilityE2eHarness.js');
    mountSidebarCompatibilityE2E();
  });
}

test('mounts pending suggestions and unconfirmed authorizations through pure Vapor', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await mount(page);

  await expect(page.getByTestId('pending-suggestion')).toBeVisible();
  await page.getByTestId('pending-suggestion').click();
  await expect.poll(() => page.evaluate(() => window.__sidebarCompatibilityVueE2E.frozenActivations)).toBe(1);
  await expect(page.getByTestId('new-authorization')).toBeVisible();
  await page.getByTestId('new-authorization').getByRole('button').first().click();
  await expect.poll(() => page.evaluate(() => window.__sidebarCompatibilityVueE2E.authConfirmed)).toBe(1);

  await page.evaluate(() => window.__sidebarCompatibilityVueE2E.setCollapsed(true));
  await expect(page.getByTestId('pending-suggestion-collapsed')).toBeVisible();
  await expect(page.getByTestId('new-authorization-collapsed')).toBeVisible();
  await page.evaluate(() => window.__sidebarCompatibilityVueE2E.destroy());
  await expect(page.locator('.sidebar-compatibility-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});

test('cleans repeated compatibility mounts without stale body state', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await mount(page);
  await expect(page.getByTestId('new-authorization')).toBeVisible();
  await page.evaluate(() => window.__sidebarCompatibilityVueE2E.destroy());
  await expect(page.locator('.sidebar-compatibility-e2e-host')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.body.classList.contains('has-pending-suggestion'))).toBe(false);
  await expect.poll(() => page.evaluate(() => document.body.classList.contains('has-unconfirmed-authorization'))).toBe(false);
  expect(runtimeErrors).toEqual([]);
});
