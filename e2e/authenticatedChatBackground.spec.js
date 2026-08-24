import { expect, test } from './authenticatedFixtures';
async function openChatBackground(page) {
    const toolsButton = page.locator('#column-left .sidebar-tools-button');
    await expect(toolsButton).toBeVisible();
    await toolsButton.click();
    const menu = page.locator('.btn-menu.active');
    await expect(menu).toBeVisible();
    await menu.locator('.btn-menu-item.settings').click();
    const settingsTab = page.locator('#column-left .settings-container:visible');
    await expect(settingsTab).toBeVisible();
    await settingsTab.getByTestId('settings-row-general').click();
    const generalTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.getByTestId('general-settings')
    });
    await expect(generalTab).toBeVisible();
    await generalTab.getByTestId('general-chat-background').click();
    const backgroundTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.getByTestId('chat-background-settings')
    });
    await expect(backgroundTab).toBeVisible();
    return backgroundTab;
}
async function closeCurrentTab(page) {
    await page.locator('#column-left .sidebar-slider-item:visible .sidebar-close-button').click();
}
async function openColorTab(page, backgroundTab) {
    await backgroundTab.getByTestId('chat-background-color').click();
    const colorTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.getByTestId('background-color-settings')
    });
    await expect(colorTab).toBeVisible();
    return colorTab;
}
test('migrated chat background controls preserve navigation and runtime stability', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    const backgroundTab = await openChatBackground(page);
    const wallpaperGrid = backgroundTab.getByTestId('chat-background-grid');
    await expect(wallpaperGrid).toHaveAttribute('aria-busy', 'false');
    await expect(wallpaperGrid.locator('.grid-item')).not.toHaveCount(0);
    const activeWallpaper = wallpaperGrid.locator('.grid-item.active');
    await expect(activeWallpaper).toHaveCount(1);
    await activeWallpaper.click();
    const blur = backgroundTab.getByTestId('chat-background-blur');
    if (await blur.isEnabled()) {
        const initialBlur = await blur.isChecked();
        await blur.setChecked(!initialBlur);
        await blur.setChecked(initialBlur);
    }
    const colorTab = await openColorTab(page, backgroundTab);
    const activeColor = colorTab.locator('.grid-item.active');
    if (await activeColor.count()) {
        await activeColor.click();
    }
    else {
        const hexInput = colorTab.locator('.color-picker input').first();
        await expect(hexInput).toBeVisible();
        await hexInput.fill(await hexInput.inputValue());
    }
    await closeCurrentTab(page);
    await expect(backgroundTab).toBeVisible();
    expect(runtimeErrors).toEqual([]);
});
