import {expect, test} from './authenticatedFixtures';
import type {Locator, Page} from '@playwright/test';

async function openSettings(page: Page) {
  const toolsButton = page.locator('#column-left .sidebar-tools-button');
  await expect(toolsButton).toBeVisible();
  await toolsButton.click();

  const menu = page.locator('.btn-menu.active');
  await expect(menu).toBeVisible();
  await menu.locator('.btn-menu-item').filter({hasText: /^Settings$/}).click();

  const settingsTab = page.locator('#column-left .settings-container:visible');
  await expect(settingsTab).toBeVisible();
  return settingsTab;
}

async function openDataStorage(page: Page) {
  const settingsTab = await openSettings(page);
  await settingsTab.getByTestId('settings-row-data').click();

  const dataTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId('data-storage-settings')
  });
  await expect(dataTab).toBeVisible();
  return dataTab;
}

async function openAutoDownload(dataTab: Locator, page: Page, kind: 'photos' | 'videos' | 'files', testId: string) {
  await dataTab.getByTestId('data-storage-' + kind).click();
  const childTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId(testId)
  });
  await expect(childTab).toBeVisible();
  return childTab;
}

async function closeCurrentTab(page: Page) {
  await page.locator('#column-left .sidebar-slider-item:visible .sidebar-close-button').click();
}

test('navigates auto-download media tabs and persists a peer setting', async({authenticatedPage: page, runtimeErrors}) => {
  await expect(page.locator('#page-chats')).toBeVisible();

  const dataTab = await openDataStorage(page);
  const photoTab = await openAutoDownload(dataTab, page, 'photos', 'auto-download-photo-settings');
  const contactsToggle = photoTab.getByTestId('auto-download-photo-contacts');
  const initialContacts = await contactsToggle.isChecked();
  await contactsToggle.click();
  await expect(contactsToggle).toBeChecked({checked: !initialContacts});
  await closeCurrentTab(page);

  const reopenedPhotoTab = await openAutoDownload(dataTab, page, 'photos', 'auto-download-photo-settings');
  await expect(reopenedPhotoTab.getByTestId('auto-download-photo-contacts')).toBeChecked({checked: !initialContacts});
  await closeCurrentTab(page);

  const videoTab = await openAutoDownload(dataTab, page, 'videos', 'auto-download-video-settings');
  await expect(videoTab.getByTestId('auto-download-video-contacts')).toBeVisible();
  await closeCurrentTab(page);

  const fileTab = await openAutoDownload(dataTab, page, 'files', 'auto-download-file-settings');
  await expect(fileTab.getByTestId('auto-download-file-size')).toBeVisible();
  await expect(fileTab.getByTestId('auto-download-file-size-input')).toHaveValue(/0\.\d+|1/);
  await closeCurrentTab(page);

  const restorePhotoTab = await openAutoDownload(dataTab, page, 'photos', 'auto-download-photo-settings');
  await restorePhotoTab.getByTestId('auto-download-photo-contacts').click();
  await expect(restorePhotoTab.getByTestId('auto-download-photo-contacts')).toBeChecked({checked: initialContacts});
  await closeCurrentTab(page);

  expect(runtimeErrors).toEqual([]);
});
