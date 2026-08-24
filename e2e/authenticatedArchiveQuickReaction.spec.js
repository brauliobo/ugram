import { expect, test } from './authenticatedFixtures';
async function openToolsMenu(page) {
    const toolsButton = page.locator('#column-left .sidebar-tools-button');
    await expect(toolsButton).toBeVisible();
    await toolsButton.click();
    const menu = page.locator('.btn-menu.active');
    await expect(menu).toBeVisible();
    return menu;
}
async function openSettings(page) {
    const menu = await openToolsMenu(page);
    await menu.locator('.btn-menu-item').filter({ hasText: /^Settings$/ }).click();
    const settingsTab = page.locator('#column-left .settings-container:visible');
    await expect(settingsTab).toBeVisible();
    return settingsTab;
}
async function openArchiveSettings(page) {
    const toolsMenu = await openToolsMenu(page);
    const archiveItem = toolsMenu.locator('.btn-menu-item').filter({ hasText: /^Archived Chats$/ });
    if (!await archiveItem.count())
        return undefined;
    await archiveItem.click();
    const archiveTab = page.locator('#column-left .sidebar-slider-item:visible').filter({ has: page.locator('archive-dialog') });
    await expect(archiveTab).toBeVisible();
    await archiveTab.locator('archive-dialog').click({ button: 'right' });
    const archiveMenu = page.locator('.btn-menu.active');
    await expect(archiveMenu).toBeVisible();
    await archiveMenu.locator('.btn-menu-item').filter({ hasText: /^Archive Settings$/ }).click();
    const settingsTab = page.locator('#column-left .sidebar-slider-item:visible').filter({ has: page.getByTestId('archive-settings') });
    await expect(settingsTab).toBeVisible();
    return settingsTab;
}
async function openQuickReaction(page) {
    const settingsTab = await openSettings(page);
    await settingsTab.locator('.row').filter({ hasText: /^Stickers and Emoji$/ }).click();
    const stickersTab = page.locator('#column-left .sidebar-slider-item:visible').filter({ hasText: 'Stickers and Emoji' });
    await expect(stickersTab).toBeVisible();
    await stickersTab.locator('.row').filter({ hasText: /^Quick Reaction$/ }).click();
    const quickReactionTab = page.locator('#column-left .sidebar-slider-item:visible').filter({ has: page.getByTestId('quick-reaction-settings') });
    await expect(quickReactionTab).toBeVisible();
    return quickReactionTab;
}
async function closeCurrentTab(tab) {
    await tab.locator('.sidebar-close-button').click();
}
test('migrated archive and quick reaction settings persist without runtime errors', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    let archiveSettings = await openArchiveSettings(page);
    if (!archiveSettings) {
        test.skip(true, 'The authorized account has no visible Archived Chats entry');
        return;
    }
    const archiveToggle = archiveSettings.getByTestId('archive-settings-keep-unmuted');
    await expect(archiveToggle).toHaveCount(1);
    const archiveValue = await archiveToggle.isChecked();
    await archiveToggle.click();
    await expect(archiveToggle).toBeChecked({ checked: !archiveValue });
    const archiveSaveButton = page.getByTestId('archive-settings-save');
    await expect(archiveSaveButton).toBeVisible();
    await archiveSaveButton.click();
    await expect(page.getByTestId('archive-settings')).toHaveCount(0);
    archiveSettings = await openArchiveSettings(page);
    if (!archiveSettings)
        throw new Error('Archive settings did not reopen');
    await expect(archiveSettings.getByTestId('archive-settings-keep-unmuted')).toBeChecked({ checked: !archiveValue });
    await closeCurrentTab(archiveSettings);
    let quickReactionTab = await openQuickReaction(page);
    const options = quickReactionTab.getByTestId('quick-reaction-option');
    const optionCount = await options.count();
    if (optionCount) {
        const selected = quickReactionTab.locator('input[name="quick-reaction"]:checked');
        const selectedReaction = await selected.getAttribute('value');
        let option = options.first();
        if (optionCount > 1 && await option.getAttribute('data-reaction') === selectedReaction) {
            option = options.nth(1);
        }
        await option.locator('input[type="radio"]').check();
        const chosenReaction = await option.getAttribute('data-reaction');
        await expect(option.locator('input[type="radio"]')).toBeChecked();
        await closeCurrentTab(quickReactionTab);
        quickReactionTab = await openQuickReaction(page);
        await expect(quickReactionTab.locator(`input[name="quick-reaction"][value="${chosenReaction}"]`)).toBeChecked();
        await closeCurrentTab(quickReactionTab);
    }
    else {
        await closeCurrentTab(quickReactionTab);
    }
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#page-chats')).toBeVisible();
    archiveSettings = await openArchiveSettings(page);
    if (!archiveSettings)
        throw new Error('Archive settings did not reopen after reload');
    await expect(archiveSettings.getByTestId('archive-settings-keep-unmuted')).toBeChecked({ checked: !archiveValue });
    await closeCurrentTab(archiveSettings);
    expect(runtimeErrors).toEqual([]);
});
