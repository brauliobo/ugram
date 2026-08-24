import {expect, test} from './authenticatedFixtures';
import type {Locator, Page} from '@playwright/test';

async function openSettings(page: Page) {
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

async function openDataStorage(page: Page, settingsTab: Locator) {
  await settingsTab.getByTestId('settings-row-data').click();

  const dataTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId('data-storage-settings')
  });
  await expect(dataTab).toBeVisible();
  return dataTab;
}

async function closeDataStorage(page: Page) {
  await page.locator('#column-left .sidebar-slider-item:visible .sidebar-close-button').click();
}

test('opens and persists the Data and Storage settings vertical', async({authenticatedPage: page, runtimeErrors}) => {
  await expect(page.locator('#page-chats')).toBeVisible();

  let settingsTab = await openSettings(page);
  let dataTab = await openDataStorage(page, settingsTab);
  const dataRoot = dataTab.getByTestId('data-storage-settings');
  const autoDownloadToggle = dataTab.getByTestId('data-storage-auto-download-toggle');
  const originalAutoDownload = await autoDownloadToggle.isChecked();

  await expect(dataRoot).toHaveAttribute('dir', /^(ltr|rtl)$/);
  await expect(dataTab.getByTestId('data-storage-auto-download')).toBeVisible();
  await expect(dataTab.getByTestId('data-storage-storage-quota')).toContainText('Estimated storage quota');
  await expect(dataTab.getByTestId('data-storage-storage-quota').locator('button').filter({hasText: 'Clear'})).not.toHaveCount(0);

  await dataTab.getByTestId('data-storage-photos').click();
  const photoTab = page.locator('#column-left .sidebar-slider-item:visible').filter({hasText: 'Auto-download photos'});
  await expect(photoTab).toBeVisible();
  await photoTab.locator('.sidebar-close-button').click();
  await expect(dataRoot).toBeVisible();

  await autoDownloadToggle.click();
  await expect(autoDownloadToggle).toBeChecked({checked: !originalAutoDownload});
  await closeDataStorage(page);

  settingsTab = await openSettings(page);
  dataTab = await openDataStorage(page, settingsTab);
  await expect(dataTab.getByTestId('data-storage-auto-download-toggle')).toBeChecked({checked: !originalAutoDownload});

  await page.reload({waitUntil: 'domcontentloaded'});
  await expect(page.locator('#page-chats')).toBeVisible();
  settingsTab = await openSettings(page);
  dataTab = await openDataStorage(page, settingsTab);
  await expect(dataTab.getByTestId('data-storage-auto-download-toggle')).toBeChecked({checked: !originalAutoDownload});

  await dataTab.getByTestId('data-storage-auto-download-toggle').click();
  await closeDataStorage(page);
  expect(runtimeErrors).toEqual([]);
});
