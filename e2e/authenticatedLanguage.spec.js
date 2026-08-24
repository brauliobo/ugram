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
async function openLanguage(page, settingsTab) {
    const languageRow = settingsTab.locator('.profile-buttons > .row').filter({
        has: page.locator('.row-icon.language')
    });
    await expect(languageRow).toHaveCount(1);
    await languageRow.click();
    const languageTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.locator('[data-testid="language-settings"]')
    });
    await expect(languageTab).toBeVisible();
    return languageTab;
}
test('opens, searches, selects, and persists the Language settings vertical', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    await expect.poll(() => page.evaluate(() => {
        var _a;
        const rootScope = window.rootScope;
        const myId = (_a = rootScope === null || rootScope === void 0 ? void 0 : rootScope.getMyId) === null || _a === void 0 ? void 0 : _a.call(rootScope);
        return typeof myId === 'number' && myId !== 0;
    })).toBe(true);
    let settingsTab = await openSettings(page);
    let languageTab = await openLanguage(page, settingsTab);
    const languageRoot = languageTab.getByTestId('language-settings');
    const languageList = languageTab.getByTestId('language-list');
    const search = languageTab.getByTestId('language-search');
    await expect(languageRoot).toHaveAttribute('dir', /^(ltr|rtl)$/);
    await expect(languageList).toBeVisible();
    await expect(languageTab.locator('[data-testid^="language-option-"]')).not.toHaveCount(0);
    await search.fill('English');
    await expect(languageTab.getByTestId('language-option-en')).toBeVisible();
    await expect(languageTab.locator('[data-testid^="language-option-"]')).toHaveCount(1);
    const englishOption = languageTab.getByTestId('language-option-en');
    const englishRadio = englishOption.getByRole('radio');
    await englishRadio.check();
    await expect.poll(() => languageRoot.getAttribute('data-language-load-error')).toBe('false');
    await languageTab.locator('.sidebar-close-button').click();
    await expect(settingsTab).toBeVisible();
    languageTab = await openLanguage(page, settingsTab);
    await expect(languageTab.getByTestId('language-option-en').getByRole('radio')).toBeChecked();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#page-chats')).toBeVisible();
    settingsTab = await openSettings(page);
    languageTab = await openLanguage(page, settingsTab);
    await expect(languageTab.getByTestId('language-settings')).toHaveAttribute('dir', /^(ltr|rtl)$/);
    await expect(languageTab.getByTestId('language-option-en').getByRole('radio')).toBeChecked();
    expect(runtimeErrors).toEqual([]);
});
