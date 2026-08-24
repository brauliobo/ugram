import {expect, test} from './fixtures';

async function mountHarness(page) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountConversationUserProfileE2E} = await import(modulePath);
    mountConversationUserProfileE2E();
  }, '/src/components/chat/conversationUserProfileE2eHarness.js');
}

async function expectPopupWithinViewport(page, minimumMargin) {
  const geometry = await page.locator('.popup-user-profile.active .popup-container').evaluate((container) => {
    const bounds = container.getBoundingClientRect();
    return {
      height: bounds.height,
      left: bounds.left,
      right: innerWidth - bounds.right,
      viewportHeight: innerHeight,
      width: bounds.width
    };
  });

  expect(geometry.left).toBeGreaterThanOrEqual(minimumMargin - 1);
  expect(geometry.right).toBeGreaterThanOrEqual(minimumMargin - 1);
  expect(geometry.height).toBeLessThanOrEqual(geometry.viewportHeight);
  return geometry;
}

test('routes only message avatars to a real profile popup', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await mountHarness(page);

  await page.getByTestId('message-sender-avatar').click();
  const popup = page.locator('.popup-user-profile.active');
  await expect(popup).toBeVisible();
  await expect(popup.locator('.profile-content')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__conversationUserProfileE2E.getState())).toEqual({
    conversationNavigations: 0,
    profileRoutes: 1
  });

  const geometry = await expectPopupWithinViewport(page, 48);
  expect(geometry.width).toBeGreaterThanOrEqual(527);
  expect(geometry.width).toBeLessThanOrEqual(529);
  expect(await popup.locator('.scrollable').evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);

  await popup.locator('.popup-close').click();
  await expect(page.locator('.popup-user-profile.active')).toHaveCount(0);

  await page.getByTestId('chat-list-row').click();
  await expect(page.locator('.popup-user-profile.active')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__conversationUserProfileE2E.getState())).toEqual({
    conversationNavigations: 1,
    profileRoutes: 1
  });

  await page.evaluate(() => window.__conversationUserProfileE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});

test('keeps the profile popup inside a compact desktop viewport', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 420, height: 640});
  await mountHarness(page);
  await page.getByTestId('message-sender-avatar').click();

  const popup = page.locator('.popup-user-profile.active');
  await expect(popup).toBeVisible();
  const geometry = await expectPopupWithinViewport(page, 16);
  expect(geometry.width).toBeLessThanOrEqual(388);
  expect(await popup.locator('.scrollable').evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);

  await popup.locator('.popup-close').click();
  await expect(page.locator('.popup-user-profile.active')).toHaveCount(0);
  await page.evaluate(() => window.__conversationUserProfileE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});
