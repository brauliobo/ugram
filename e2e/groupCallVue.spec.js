import {expect, test} from './fixtures';

test('renders and controls the Vapor group-call surface across desktop and phone widths', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountGroupCallE2E} = await import(modulePath);
    mountGroupCallE2E();
  }, '/src/vue/call/groupCallE2eHarness.js');

  const popup = page.getByTestId('group-call-popup');
  await expect(popup).toBeVisible();
  await expect(popup.getByRole('heading', {name: 'Design room'})).toBeVisible();
  await expect(popup.locator('.group-call-participant')).toHaveCount(2);
  await expect(popup.locator('[data-fake-stream="true"]')).toHaveCount(1);

  await popup.getByRole('button', {name: 'Camera'}).click();
  await popup.getByRole('button', {name: 'Mute'}).click();
  await popup.getByRole('button', {name: 'Settings'}).first().click();
  await popup.locator('[data-call-source="77"]').click();
  await expect.poll(() => page.evaluate(() => window.__groupCallVueE2E.getState())).toMatchObject({
    pinnedSource: 77,
    settingsCalls: 1,
    toggleMutedCalls: 1,
    toggleVideoCalls: 1
  });

  await page.setViewportSize({width: 390, height: 700});
  await page.evaluate(() => window.__groupCallVueE2E.resize(390, 700));
  await expect(popup.locator('.group-call-native__participants')).toBeVisible();
  const bodyColumns = await popup.locator('.group-call-native__body').evaluate((element) => getComputedStyle(element).gridTemplateColumns);
  expect(bodyColumns.split(' ')).toHaveLength(1);

  await page.evaluate(() => window.__groupCallVueE2E.destroy());
  await expect(popup).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
