import {expect, test} from './authenticatedFixtures';

async function openSettings(page) {
  const toolsButton = page.locator('#column-left .sidebar-tools-button');
  await expect(toolsButton).toBeVisible();
  await toolsButton.click();
  const menu = page.locator('.btn-menu.active');
  await expect(menu).toBeVisible();
  await menu.locator('.btn-menu-item.settings').click();
  const settingsTab = page.locator('#column-left .settings-container:visible');
  await expect(settingsTab).toBeVisible();
  await expect(settingsTab.getByTestId('settings-overview')).toBeVisible();
  return settingsTab;
}

async function openAndClose(settingsTab, page, target, testId) {
  const row = settingsTab.getByTestId(`settings-row-${target}`);
  await expect(row).toBeVisible();
  await row.click();
  const childTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId(testId)
  });
  await expect(childTab).toBeVisible();
  await expect(childTab.getByTestId(testId)).toBeVisible();
  await childTab.locator('.sidebar-close-button').click();
  await expect(settingsTab.getByTestId('settings-overview')).toBeVisible();
}

test('navigates every non-data settings route and returns through the native slider', async({authenticatedPage: page, runtimeErrors}) => {
  await expect(page.locator('#page-chats')).toBeVisible();
  const settingsTab = await openSettings(page);
  const routes = [
    ['notifications', 'notifications-settings'],
    ['privacy', 'privacy-and-security-settings'],
    ['general', 'general-settings'],
    ['ugram', 'ugram-settings'],
    ['power-saving', 'power-saving-root'],
    ['archive', 'archive-settings'],
    ['quick-reaction', 'quick-reaction-settings'],
    ['folders', 'chat-folders-tab'],
    ['stickers', 'stickers-emoji-settings'],
    ['speakers', 'speakers-camera-settings'],
    ['language', 'language-settings'],
    ['keyboard', 'keyboard-shortcuts']
  ];
  for(const [target, testId] of routes) await openAndClose(settingsTab, page, target, testId);
  expect(runtimeErrors).toEqual([]);
});
