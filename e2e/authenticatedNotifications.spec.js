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
    return settingsTab;
}
async function openNotifications(page) {
    const settingsTab = await openSettings(page);
    await settingsTab.getByTestId('settings-row-notifications').click();
    const notificationsTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.getByTestId('notifications-settings')
    });
    await expect(notificationsTab).toBeVisible();
    await expect(notificationsTab.getByTestId('notifications-settings')).toHaveAttribute('data-ready', 'true');
    return { settingsTab, notificationsTab };
}
async function closeNotifications(page) {
    await page.locator('#column-left .sidebar-slider-item:visible .sidebar-close-button').click();
}
async function expectPersistedToggle(input, checked) {
    await expect.poll(() => input.isChecked()).toBe(checked);
}
test('opens, changes, and persists the Notifications settings vertical', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    let { settingsTab, notificationsTab } = await openNotifications(page);
    const notificationsRoot = notificationsTab.getByTestId('notifications-settings');
    const soundToggle = notificationsTab.getByTestId('notifications-sound-toggle');
    const sentSoundToggle = notificationsTab.getByTestId('notifications-sent-message-sound');
    const privateEnabledToggle = notificationsTab.getByTestId('notifications-inputNotifyUsers-enabled');
    const privatePreviewToggle = notificationsTab.getByTestId('notifications-inputNotifyUsers-preview');
    const originalSound = await soundToggle.isChecked();
    const originalSentSound = await sentSoundToggle.isChecked();
    const originalPrivateEnabled = await privateEnabledToggle.isChecked();
    const originalPrivatePreview = await privatePreviewToggle.isChecked();
    await soundToggle.click();
    await sentSoundToggle.click();
    await privateEnabledToggle.click();
    await privatePreviewToggle.click();
    const changedSound = !originalSound;
    const changedSentSound = !originalSentSound;
    const changedPrivateEnabled = !originalPrivateEnabled;
    const changedPrivatePreview = !originalPrivatePreview;
    await expect(soundToggle).toBeChecked({ checked: changedSound });
    await expect(sentSoundToggle).toBeChecked({ checked: changedSentSound });
    await expect(privateEnabledToggle).toBeChecked({ checked: changedPrivateEnabled });
    await expect(privatePreviewToggle).toBeChecked({ checked: changedPrivatePreview });
    await expect(notificationsTab.getByTestId('notifications-groups')).toBeVisible();
    await expect(notificationsTab.getByTestId('notifications-inputNotifyBroadcasts')).toBeVisible();
    await closeNotifications(page);
    await expect(settingsTab).toBeVisible();
    ({ settingsTab, notificationsTab } = await openNotifications(page));
    await expectPersistedToggle(notificationsTab.getByTestId('notifications-sound-toggle'), changedSound);
    await expectPersistedToggle(notificationsTab.getByTestId('notifications-sent-message-sound'), changedSentSound);
    await expectPersistedToggle(notificationsTab.getByTestId('notifications-inputNotifyUsers-enabled'), changedPrivateEnabled);
    await expectPersistedToggle(notificationsTab.getByTestId('notifications-inputNotifyUsers-preview'), changedPrivatePreview);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#page-chats')).toBeVisible();
    ({ settingsTab, notificationsTab } = await openNotifications(page));
    await expectPersistedToggle(notificationsTab.getByTestId('notifications-sound-toggle'), changedSound);
    await expectPersistedToggle(notificationsTab.getByTestId('notifications-sent-message-sound'), changedSentSound);
    await expectPersistedToggle(notificationsTab.getByTestId('notifications-inputNotifyUsers-enabled'), changedPrivateEnabled);
    await expectPersistedToggle(notificationsTab.getByTestId('notifications-inputNotifyUsers-preview'), changedPrivatePreview);
    await expect(notificationsRoot).toHaveAttribute('data-ready', 'true');
    await soundToggle.click();
    await sentSoundToggle.click();
    await privateEnabledToggle.click();
    await privatePreviewToggle.click();
    await closeNotifications(page);
    expect(runtimeErrors).toEqual([]);
});
