import {expect, test} from '../telegram';

async function openSettings(page) {
  await page.getByRole('navigation', {name: 'Main navigation'}).getByRole('button', {name: 'Settings'}).click();
  const settingsTab = page.locator('#column-left .settings-container:visible');
  await expect(settingsTab).toBeVisible();
  return settingsTab;
}

test('V04: download files, retry failed download, jump to chat, set auto-download, check and clear storage cache', async({page, telegram, boot}) => {
  const {world} = telegram;
  const {media} = world.files;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});

  media.sendPhoto(bob, alice, {caption: 'Cached pic', width: 400, height: 300, minBytes: 4096});
  const docSent = media.sendDocument(bob, alice, {
    fileName: 'release_bundle.zip',
    mimeType: 'application/zip',
    minBytes: 3_200_000,
    caption: 'Report archive'
  });

  await boot([alice]);

  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await expect(page.locator('.bubble', {hasText: 'Cached pic'}).locator('img.media-photo:not(.thumbnail)')).toBeVisible();

  // Fail the first document download attempt cleanly, then retry from Downloads tab.
  const docBubble = page.locator('.bubble', {hasText: 'release_bundle.zip'});
  await expect(docBubble).toBeVisible();

  const docId = String(docSent.message.media.document.id);
  telegram.failNext('upload.getFile', 'LOCATION_INVALID', (p) => String(p.location?.id) === docId);
  await docBubble.locator('.document').click({button: 'right'});
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: /Download/}).click();

  let settingsTab = await openSettings(page);
  await settingsTab.getByTestId('settings-row-downloads').click();
  const downloadsTab = page.getByTestId('downloads-tab');
  await expect(downloadsTab).toBeVisible();

  const item = downloadsTab.locator('.downloads-item', {hasText: 'release_bundle.zip'});
  await expect(item).toBeVisible();
  await expect(item).toHaveClass(/is-failed/, {timeout: 15_000});
  await downloadsTab.getByTestId('downloads-filter-failed').click();
  await expect(item).toBeVisible();

  const retryBtn = item.getByRole('button', {name: 'Retry download'});
  await expect(retryBtn).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await retryBtn.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('release_bundle.zip');
  await download.path();
  await downloadsTab.getByTestId('downloads-filter-completed').click();
  await expect(item).toContainText('Completed');

  // Search in Downloads tab, then jump back to message in chat.
  await downloadsTab.getByTestId('downloads-search-input').fill('release_bundle');
  await expect(item).toBeVisible();
  await item.getByTestId('downloads-show-in-chat-btn').click();
  await expect(page.locator('.chat.active .bubble', {hasText: 'release_bundle.zip'})).toBeVisible();
  await expect(page.locator('#column-left .settings-container')).toHaveCount(0);

  // Clear completed download item after verifying jump-to-chat, then inspect Data & Storage.
  settingsTab = await openSettings(page);
  await settingsTab.getByTestId('settings-row-downloads').click();
  await expect(downloadsTab).toBeVisible();
  await downloadsTab.getByTestId('downloads-clear-completed').click();
  await expect(downloadsTab.getByTestId('downloads-empty')).toBeVisible();

  // Navigate back to Data and Storage settings: configure auto-download and verify persistence after reload.
  await page.locator('#column-left .sidebar-slider-item:has([data-testid="downloads-tab"]) .sidebar-close-button').click();
  await settingsTab.getByTestId('settings-row-data').click();
  const dataRoot = page.getByTestId('data-storage-settings');
  await expect(dataRoot).toBeVisible();

  const quota = page.getByTestId('data-storage-storage-quota');
  await expect(quota).toContainText('Estimated storage quota');
  for(const row of ['cached-files', 'images', 'videos', 'stickers', 'other', 'stream-chunks']) {
    await expect(quota.getByTestId(`storage-quota-${row}`)).toBeVisible();
  }
  for(const input of ['ttl', 'size']) {
    const control = quota.getByTestId(`storage-quota-${input}-input`);
    await expect(control).toHaveAttribute('type', 'range');
  }
  await expect(quota.getByTestId('storage-quota-cached-files')).not.toContainText('0 B');

  const images = quota.getByTestId('storage-clear-images');
  await expect(images).toBeEnabled();
  await images.click();
  await page.locator('.popup-confirmation .popup-button', {hasText: /Clear|Delete/i}).click();
  await expect(images).toBeDisabled();
  await expect(quota.getByTestId('storage-quota-images')).toContainText('0 B');

  await dataRoot.getByTestId('data-storage-videos').click();
  await expect(page.getByTestId('auto-download-video-settings')).toBeVisible();
  await page.locator('#column-left .sidebar-slider-item:has([data-testid="auto-download-video-settings"]) .sidebar-close-button').click();

  await dataRoot.getByTestId('data-storage-photos').click();
  const photoTab = page.getByTestId('auto-download-photo-settings');
  await expect(photoTab).toBeVisible();
  const contactsToggle = photoTab.getByTestId('auto-download-photo-contacts');
  const initialContacts = await contactsToggle.isChecked();
  await photoTab.locator('.row-clickable', {hasText: 'Contacts'}).click();
  await expect(contactsToggle).toBeChecked({checked: !initialContacts});
  await page.locator('#column-left .sidebar-slider-item:has([data-testid="auto-download-photo-settings"]) .sidebar-close-button').click();

  await dataRoot.getByTestId('data-storage-files').click();
  const fileTab = page.getByTestId('auto-download-file-settings');
  await expect(fileTab).toBeVisible();
  const fileSizeInput = fileTab.getByTestId('auto-download-file-size-input');
  await fileSizeInput.fill('0.75');
  await expect(fileTab.getByTestId('auto-download-file-size-value')).toContainText('MB');
  await page.locator('#column-left .sidebar-slider-item:has([data-testid="auto-download-file-settings"]) .sidebar-close-button').click();

  // Disable automatic media download master toggle, verify peer rows disable, then re-enable.
  const autoDownloadToggle = dataRoot.getByTestId('data-storage-auto-download-toggle');
  const autoDownloadRow = dataRoot.getByTestId('data-storage-auto-download').locator('.row-clickable').first();
  await expect(autoDownloadToggle).toBeChecked();
  await autoDownloadRow.click();
  await expect(autoDownloadToggle).not.toBeChecked();
  await expect(dataRoot.getByTestId('data-storage-photos')).toHaveAttribute('aria-disabled', 'true');
  await autoDownloadRow.click();
  await expect(autoDownloadToggle).toBeChecked();

  // Clear cached files via confirmation popup and verify quota drops to 0 B.
  await quota.getByTestId('storage-quota-clear-files').click();
  await page.locator('.popup-confirmation .popup-button', {hasText: /Clear|Delete/i}).click();
  await expect(page.locator('.popup-confirmation')).toHaveCount(0);
  await expect(quota.getByTestId('storage-quota-cached-files')).toContainText('0 B');

  // Reload and confirm auto-download setting persisted.
  await page.reload();
  await expect(page.getByTestId('ugram-cold-shell')).toHaveCount(0);
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toBeVisible();
  settingsTab = await openSettings(page);
  await settingsTab.getByTestId('settings-row-data').click();
  await page.getByTestId('data-storage-photos').click();
  await expect(page.getByTestId('auto-download-photo-contacts')).toBeChecked({checked: !initialContacts});
  await page.locator('#column-left .sidebar-slider-item:has([data-testid="auto-download-photo-settings"]) .sidebar-close-button').click();
  await page.getByTestId('data-storage-files').click();
  await expect(page.getByTestId('auto-download-file-size-input')).toHaveValue('0.75');
});
