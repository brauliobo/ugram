import {expect, test} from './fixtures';

test('creates a channel with keyboard, error recovery, upload, navigation, RTL, and tablet geometry', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 744, height: 900});
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    document.documentElement.dir = 'rtl';
    const {mountNewChannelE2E} = await import(modulePath);
    mountNewChannelE2E();
  }, '/src/vue/settings/newChannelE2eHarness.js');
  await expect(page.getByTestId('new-channel-tab')).toBeVisible();
  await expect(page.getByTestId('new-channel-name')).toBeFocused();
  await expect(page.getByTestId('new-channel-next')).toBeHidden();
  await page.getByTestId('new-channel-name').fill('Announcements');
  await page.getByTestId('new-channel-name').press('Enter');
  await expect(page.getByTestId('new-channel-description')).toBeFocused();
  await page.getByTestId('new-channel-description').fill('Weekly updates');
  await page.evaluate(() => window.__newChannelVueE2E.failNext = true);
  await page.getByTestId('new-channel-description').press('Control+Enter');
  await expect(page.getByTestId('new-channel-error')).toBeVisible();
  await expect(page.getByTestId('new-channel-next')).toBeEnabled();
  await page.getByTestId('new-channel-next').click();
  await expect.poll(() => page.evaluate(() => window.__newChannelVueE2E.createdOptions)).toEqual({
    title: 'Announcements',
    about: 'Weekly updates',
    broadcast: true
  });
  await expect.poll(() => page.evaluate(() => window.__newChannelVueE2E.editedPhoto)).toMatchObject({channelId: 77});
  await expect.poll(() => page.evaluate(() => window.__newChannelVueE2E.callbackChannelId)).toBe(77);
  await expect.poll(() => page.evaluate(() => window.__newChannelVueE2E.openedPeerId)).toBe(-77);
  await expect.poll(() => page.evaluate(() => window.__newChannelVueE2E.addMembersPeerId)).toBe(-77);
  expect(await page.getByTestId('new-channel-tab').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  const avatarCleared = await page.evaluate(() => {
    const state = window.__newChannelVueE2E;
    state.destroy();
    return state.avatarCleared;
  });
  expect(avatarCleared).toBe(true);
  await expect(page.locator('.new-channel-e2e-host, [data-testid="new-channel-next"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.__newChannelVueE2E)).toBeUndefined();
  expect(runtimeErrors).toEqual([]);
});
