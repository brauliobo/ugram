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
async function openChild(settingsTab, page, target, testId) {
    const row = settingsTab.getByTestId(`settings-row-${target}`);
    await expect(row).toBeVisible();
    await row.click();
    const childTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.getByTestId(testId)
    });
    await expect(childTab).toBeVisible();
    return childTab;
}
async function closeChild(page) {
    await page.locator('#column-left .sidebar-slider-item:visible .sidebar-close-button').click();
}
test('opens the Vue Settings overview, reaches a migrated child, and returns', async({authenticatedPage: page, runtimeErrors}) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    const settingsTab = await openSettings(page);
    const usesSwiftDesktopShell = await page.evaluate(() => document.documentElement.classList.contains('is-ugram-ux-swift') && window.innerWidth > 925);
    if(usesSwiftDesktopShell) {
        const bottomBar = page.locator('.ugram-sidebar-bottom-bar');
        await expect(bottomBar).toBeVisible();
        await expect(bottomBar.getByRole('button', {name: 'Settings'})).toHaveAttribute('aria-current', 'page');
        await expect(bottomBar.locator('.ugram-sidebar-bottom-bar__button.is-selected')).toHaveCount(1);
        const settingsSearch = settingsTab.getByTestId('settings-search');
        await expect(settingsSearch).toBeVisible();
        await settingsSearch.fill('general');
        await expect(settingsTab.getByTestId('settings-row-general')).toBeVisible();
        await expect(settingsTab.getByTestId('settings-row-notifications')).toHaveCount(0);
        await settingsSearch.fill('');
    }
    for(const target of [
        ['notifications', 'settings-row-notifications'],
        ['data', 'settings-row-data'],
        ['general', 'general-settings'],
        ['ugram', 'ugram-settings'],
        ['language', 'language-settings'],
        ['power-saving', 'power-saving-root'],
        ['archive', 'archive-settings'],
        ['quick-reaction', 'quick-reaction-settings'],
        ['speakers', 'speakers-camera-settings']
    ]) {
        await expect(settingsTab.getByTestId(target[1])).toBeVisible();
    }
    const childTab = await openChild(settingsTab, page, 'ugram', 'ugram-settings');
    await expect(childTab.getByTestId('ugram-settings')).toBeVisible();
    await closeChild(page);
    await expect(settingsTab).toBeVisible();
    await expect(settingsTab.getByTestId('settings-overview')).toBeVisible();
    expect(runtimeErrors).toEqual([]);
});
