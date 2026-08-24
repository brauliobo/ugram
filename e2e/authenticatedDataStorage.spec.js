import { expect, test } from './authenticatedFixtures';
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
async function openDataStorage(page, settingsTab) {
    await settingsTab.getByTestId('settings-row-data').click();
    const dataTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.getByTestId('data-storage-settings')
    });
    await expect(dataTab).toBeVisible();
    return dataTab;
}
async function closeDataStorage(page) {
    await page.locator('#column-left .sidebar-slider-item:visible .sidebar-close-button').click();
}
test('opens and persists the Data and Storage settings vertical', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    let settingsTab = await openSettings(page);
    let dataTab = await openDataStorage(page, settingsTab);
    const dataRoot = dataTab.getByTestId('data-storage-settings');
    const autoDownloadToggle = dataTab.getByTestId('data-storage-auto-download-toggle');
    const originalAutoDownload = await autoDownloadToggle.isChecked();
    await expect(dataRoot).toHaveAttribute('dir', /^(ltr|rtl)$/);
    await expect(dataTab.getByTestId('data-storage-auto-download')).toBeVisible();
    const quota = dataTab.getByTestId('data-storage-storage-quota');
    await expect(quota).toContainText('Estimated storage quota');
    for (const row of ['cached-files', 'images', 'videos', 'stickers', 'other', 'stream-chunks']) {
        await expect(quota.getByTestId(`storage-quota-${row}`)).toBeVisible();
    }
    await expect(quota.getByTestId('storage-quota-clear-files')).toBeVisible();
    await expect(quota.getByTestId('storage-quota-clear-stream-chunks')).toBeVisible();
    await expect(quota.getByTestId('storage-quota-clear-all')).toBeVisible();
    for (const input of ['ttl', 'size']) {
        const control = quota.getByTestId(`storage-quota-${input}-input`);
        await expect(control).toBeVisible();
        await expect(control).toHaveAttribute('type', 'range');
        await expect(control).toHaveAttribute('min', '0');
        await expect(control).toHaveAttribute('max', /\d+/);
    }
    await dataTab.getByTestId('data-storage-photos').click();
    const photoTab = page.locator('#column-left .sidebar-slider-item:visible').filter({ hasText: 'Auto-download photos' });
    await expect(photoTab).toBeVisible();
    await photoTab.locator('.sidebar-close-button').click();
    await expect(dataRoot).toBeVisible();
    await autoDownloadToggle.click();
    await expect(autoDownloadToggle).toBeChecked({ checked: !originalAutoDownload });
    await closeDataStorage(page);
    await expect(page.getByTestId('data-storage-storage-quota')).toHaveCount(0);
    settingsTab = await openSettings(page);
    dataTab = await openDataStorage(page, settingsTab);
    await expect(dataTab.getByTestId('data-storage-auto-download-toggle')).toBeChecked({ checked: !originalAutoDownload });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#page-chats')).toBeVisible();
    settingsTab = await openSettings(page);
    dataTab = await openDataStorage(page, settingsTab);
    await expect(dataTab.getByTestId('data-storage-auto-download-toggle')).toBeChecked({ checked: !originalAutoDownload });
    await dataTab.getByTestId('data-storage-auto-download-toggle').click();
    await closeDataStorage(page);
    expect(runtimeErrors).toEqual([]);
});
