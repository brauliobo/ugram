import {expect, test} from './fixtures';

test('creates a group with keyboard, error recovery, members, avatar, and mobile geometry', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountNewGroupE2E} = await import(modulePath);
    mountNewGroupE2E();
  }, '/src/vue/settings/newGroupE2eHarness.js');
  await expect(page.getByTestId('new-group-tab')).toBeVisible();
  await expect(page.getByTestId('new-group-member')).toHaveCount(2);
  await expect(page.getByTestId('new-group-name')).toBeFocused();
  await expect(page.getByTestId('new-group-next')).toBeVisible();
  await page.getByTestId('new-group-name').fill('Weekend');
  await page.evaluate(() => window.__newGroupVueE2E.failNext = true);
  await page.getByTestId('new-group-name').press('Enter');
  await expect(page.getByTestId('new-group-error')).toBeVisible();
  await expect(page.getByTestId('new-group-next')).toBeEnabled();
  await page.getByTestId('new-group-next').click();
  await expect.poll(() => page.evaluate(() => window.__newGroupVueE2E.createdTitle)).toBe('Weekend');
  await expect.poll(() => page.evaluate(() => window.__newGroupVueE2E.createdUserIds)).toEqual([11, 12]);
  await expect.poll(() => page.evaluate(() => window.__newGroupVueE2E.editedPhoto)).toMatchObject({chatId: 88});
  await expect.poll(() => page.evaluate(() => window.__newGroupVueE2E.callbackChatId)).toBe(88);
  await expect.poll(() => page.evaluate(() => window.__newGroupVueE2E.openedChatId)).toBe(88);
  await expect.poll(() => page.evaluate(() => window.__newGroupVueE2E.missingInvitees)).toEqual([]);
  expect(await page.getByTestId('new-group-tab').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  const avatarCleared = await page.evaluate(() => {
    const state = window.__newGroupVueE2E;
    state.destroy();
    return state.avatarCleared;
  });
  expect(avatarCleared).toBe(true);
  await expect(page.locator('.new-group-e2e-host, [data-testid="new-group-next"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.__newGroupVueE2E)).toBeUndefined();
  expect(runtimeErrors).toEqual([]);
});
