import {expect, test} from './fixtures';

test('renders and controls the compact Vapor call plate at desktop and phone widths', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountTopbarCallE2E} = await import(modulePath);
    mountTopbarCallE2E();
  }, '/src/vue/call/topbarCallE2eHarness.js');

  const plate = page.locator('.topbar-call-e2e-host');
  await expect(plate).toContainText('Natasha Lemos Lucena');
  await expect(plate).toContainText('Connecting');
  await plate.getByRole('button', {name: 'Unmute'}).click();
  await plate.locator('.topbar-call-center').click();
  await plate.getByRole('button', {name: 'End'}).click();
  await expect.poll(() => page.evaluate(() => window.__topbarCallVueE2E.getState())).toEqual({endCalls: 1, muteCalls: 1, openCalls: 1});

  await page.setViewportSize({width: 390, height: 700});
  await expect(plate.locator('.topbar-call-title')).toBeVisible();
  expect(await plate.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

  await page.evaluate(() => window.__topbarCallVueE2E.destroy());
  await expect(plate).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
