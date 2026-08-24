import { expect, test } from './authenticatedFixtures';
async function openSettings(page) {
    const toolsButton = page.locator('#column-left .sidebar-tools-button');
    await expect(toolsButton).toBeVisible();
    await toolsButton.click();
    const menu = page.locator('.btn-menu.active');
    await expect(menu).toBeVisible();
    await menu.locator('.btn-menu-item').filter({ hasText: /^Settings$/ }).click();
    const settingsTab = page.locator('#column-left .settings-container:visible');
    await expect(settingsTab).toBeVisible();
    return settingsTab;
}
async function openPowerSaving(page) {
    const settingsTab = await openSettings(page);
    await settingsTab.locator('.row').filter({ hasText: /^General Settings/ }).click();
    const generalTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.locator('.sidebar-header__title', { hasText: /^General Settings$/ })
    });
    await expect(generalTab).toBeVisible();
    await generalTab.locator('.row').filter({ hasText: /^Power Saving Mode/ }).click();
    const powerSavingTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.locator('[data-testid="power-saving-root"]')
    });
    await expect(powerSavingTab).toBeVisible();
    return powerSavingTab;
}
async function assertPowerSavingState(tab, nestedChecked) {
    await expect(tab.getByTestId('power-saving-root')).toBeVisible();
    await expect(tab.getByTestId('power-saving-all')).toBeChecked();
    await expect(tab.getByTestId('power-saving-stickers-chat')).toBeChecked({ checked: nestedChecked });
}
test('opens, changes, and persists the Power Saving settings vertical', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    let powerSavingTab = await openPowerSaving(page);
    const allToggle = powerSavingTab.getByTestId('power-saving-all');
    if (await allToggle.isChecked()) {
        await allToggle.uncheck();
    }
    await expect(allToggle).not.toBeChecked();
    const stickersRow = powerSavingTab.getByTestId('power-saving-row-stickers');
    await stickersRow.locator('.row-title').first().click();
    const stickersChatToggle = powerSavingTab.getByTestId('power-saving-stickers-chat');
    await expect(stickersChatToggle).toBeEnabled();
    const initialNestedChecked = await stickersChatToggle.isChecked();
    await stickersChatToggle.click();
    const changedNestedChecked = !initialNestedChecked;
    await expect(stickersChatToggle).toBeChecked({ checked: changedNestedChecked });
    await allToggle.check();
    await expect(allToggle).toBeChecked();
    await expect(stickersChatToggle).toBeDisabled();
    await powerSavingTab.locator('.sidebar-close-button').click();
    powerSavingTab = await openPowerSaving(page);
    await assertPowerSavingState(powerSavingTab, changedNestedChecked);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#page-chats')).toBeVisible();
    powerSavingTab = await openPowerSaving(page);
    await assertPowerSavingState(powerSavingTab, changedNestedChecked);
    expect(runtimeErrors).toEqual([]);
});
