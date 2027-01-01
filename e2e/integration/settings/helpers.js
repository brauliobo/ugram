import {expect} from '../telegram';

export async function openSettings(page) {
  const toolsButton = page.locator('#column-left .sidebar-tools-button');
  await expect(toolsButton).toBeVisible();
  await toolsButton.click();
  const menu = page.locator('.btn-menu.active');
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', {name: /Settings/}).click();
  const settingsTab = page.locator('#column-left .settings-container:visible');
  await expect(settingsTab).toBeVisible();
  await expect(settingsTab.getByTestId('settings-overview')).toBeVisible();
  return settingsTab;
}

export async function openSettingsSubtab(page, rowTestId, childTestId) {
  const settingsTab = await openSettings(page);
  await settingsTab.getByTestId(rowTestId).click();
  const childTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId(childTestId)
  });
  await expect(childTab).toBeVisible();
  await expect(childTab.getByTestId(childTestId)).toBeVisible();
  return {settingsTab, childTab};
}

export async function closeCurrentLeftTab(page) {
  await page.locator('#column-left .sidebar-slider-item:visible .sidebar-close-button').last().click();
}
