import {expect, test} from './authenticatedFixtures';

test('boots the signed-in shell without page or worker runtime errors', async({authenticatedPage: page, runtimeErrors}) => {
  await expect(page.locator('#page-chats')).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/has-auth-pages/);
  await expect(page.locator('#main-columns')).toBeAttached();
  await expect(page.locator('#column-left')).toBeVisible();
  await expect(page.locator('#chatlist-container')).toBeAttached();
  await expect(page.locator('#column-center .chats-container')).toBeAttached();

  await expect.poll(async() => page.evaluate(() => {
    const rootScope = (window as any).rootScope;
    const myId = rootScope?.getMyId?.();
    return typeof myId === 'number' && myId !== 0;
  })).toBe(true);

  expect(runtimeErrors).toEqual([]);
});
