import {expect, test} from './fixtures';

test.use({serviceWorkers: 'block'});

test('runs every Edit Bot action in native Vue and cleans up deterministically', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountEditBotE2E} = await import(modulePath);
    mountEditBotE2E();
  }, '/src/vue/settings/editBotE2eHarness.js');
  const click = (testId) => page.getByTestId(testId).evaluate((element) => element.click());

  await expect(page.getByTestId('edit-bot-tab')).toHaveAttribute('data-ready', 'true');
  await page.setViewportSize({width: 390, height: 844});
  expect(await page.getByTestId('edit-bot-tab').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.setViewportSize({width: 768, height: 1024});
  expect(await page.getByTestId('edit-bot-tab').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

  await click('edit-bot-avatar');
  for(const action of ['intro', 'commands', 'settings']) {
    await click(`edit-bot-botfather-${action}`);
  }

  await click('edit-bot-community-open');
  await click('edit-bot-community-remove');
  await expect(page.getByTestId('edit-bot-community-add')).toBeVisible();
  await click('edit-bot-community-add');

  await click('edit-bot-secondary-secondbot');
  await click('edit-bot-username-up-thirdbot');

  await page.getByTestId('edit-bot-name').fill('Renamed Bot');
  await page.getByTestId('edit-bot-about').fill('Updated about');
  await page.getByTestId('edit-bot-username').fill('renamedbot');
  await expect(page.getByTestId('edit-bot-save')).toBeEnabled();
  await click('edit-bot-save');
  await expect.poll(() => page.evaluate(() => ({
    avatarPicks: window.__editBotVueE2E.avatarPicks,
    botFatherUrls: window.__editBotVueE2E.botFatherUrls,
    checkedUsernames: window.__editBotVueE2E.checkedUsernames,
    closed: window.__editBotVueE2E.closed,
    communityToggle: window.__editBotVueE2E.communityToggle,
    openedCommunities: window.__editBotVueE2E.openedCommunities,
    openedCommunityPicker: window.__editBotVueE2E.openedCommunityPicker,
    reorderedUsernames: window.__editBotVueE2E.reorderedUsernames,
    setBotInfo: window.__editBotVueE2E.setBotInfo,
    toggledUsernames: window.__editBotVueE2E.toggledUsernames,
    updatedUsername: window.__editBotVueE2E.updatedUsername,
    uploadedAvatar: !!window.__editBotVueE2E.uploadedAvatar
  }))).toEqual({
    avatarPicks: 1,
    botFatherUrls: [
      'https://t.me/botfather?start=testbot-intro',
      'https://t.me/botfather?start=testbot-commands',
      'https://t.me/botfather?start=testbot'
    ],
    checkedUsernames: ['renamedbot'],
    closed: 1,
    communityToggle: {communityId: 20, peerId: 10, action: 'deleted'},
    openedCommunities: [20],
    openedCommunityPicker: 1,
    reorderedUsernames: [{peerId: 10, order: ['testbot', 'thirdbot']}],
    setBotInfo: {botId: 10, name: 'Renamed Bot', about: 'Updated about'},
    toggledUsernames: [{peerId: 10, username: 'secondbot', active: false}],
    updatedUsername: 'renamedbot',
    uploadedAvatar: true
  });

  await page.evaluate(() => window.__editBotVueE2E.destroy());
  await expect(page.locator('.edit-bot-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
