import {expect, test} from './fixtures';

test('migrates new group creation with selected members, avatar upload, navigation, and cleanup', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountNewGroupE2E} = await import(modulePath);
    mountNewGroupE2E();
  }, '/src/vue/settings/newGroupE2eHarness.ts');

  await expect(page.getByTestId('new-group-tab')).toBeVisible();
  await expect(page.getByTestId('new-group-member')).toHaveCount(2);
  await expect(page.getByTestId('new-group-next')).toBeVisible();
  await page.getByTestId('new-group-name').fill('Weekend');
  await page.getByTestId('new-group-next').click();

  await expect.poll(() => page.evaluate(() => (window as any).__newGroupVueE2E.createdTitle)).toBe('Weekend');
  await expect.poll(() => page.evaluate(() => (window as any).__newGroupVueE2E.createdUserIds)).toEqual([11, 12]);
  await expect.poll(() => page.evaluate(() => (window as any).__newGroupVueE2E.editedPhoto)).toMatchObject({chatId: 88});
  await expect.poll(() => page.evaluate(() => (window as any).__newGroupVueE2E.callbackChatId)).toBe(88);
  await expect.poll(() => page.evaluate(() => (window as any).__newGroupVueE2E.openedChatId)).toBe(88);
  await expect.poll(() => page.evaluate(() => (window as any).__newGroupVueE2E.missingInvitees)).toEqual([]);

  const avatarCleared = await page.evaluate(() => {
    const state = (window as any).__newGroupVueE2E;
    state.destroy();
    return state.avatarCleared;
  });
  expect(avatarCleared).toBe(true);
  await expect(page.locator('.new-group-e2e-host, [data-testid="new-group-next"]')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__newGroupVueE2E)).toBeUndefined();
  expect(runtimeErrors).toEqual([]);
});
