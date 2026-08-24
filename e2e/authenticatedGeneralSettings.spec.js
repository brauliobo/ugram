import { expect, test } from './authenticatedFixtures';
async function openToolsMenu(page) {
    const toolsButton = page.locator('#column-left .sidebar-tools-button');
    await expect(toolsButton).toBeVisible();
    await toolsButton.click();
    const menu = page.locator('.btn-menu.active');
    await expect(menu).toBeVisible();
    return menu;
}
async function openGeneralSettings(page) {
    const menu = await openToolsMenu(page);
    await menu.locator('.btn-menu-item').filter({ hasText: /^Settings$/ }).click();
    const settingsTab = page.locator('#column-left .settings-container:visible');
    await expect(settingsTab).toBeVisible();
    await settingsTab.locator('.row').filter({ hasText: /^General Settings/ }).click();
    const generalTab = page.locator('#column-left .sidebar-slider-item:visible').filter({ has: page.getByTestId('general-settings') });
    await expect(generalTab).toBeVisible();
    return generalTab;
}
async function closeCurrentTab(page) {
    await page.locator('#column-left .sidebar-slider-item:visible .sidebar-close-button').click();
}
async function setRangeValue(page, value) {
    await page.getByTestId('general-text-size-input').evaluate((element, nextValue) => {
        const input = element;
        input.value = String(nextValue);
        input.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
}
test('migrated general settings persist representative controls without runtime errors', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    let generalTab = await openGeneralSettings(page);
    const textSizeInput = generalTab.getByTestId('general-text-size-input');
    const initialTextSize = Number(await textSizeInput.inputValue());
    const nextTextSize = initialTextSize === 20 ? 19 : initialTextSize + 1;
    await setRangeValue(page, nextTextSize);
    await expect(textSizeInput).toHaveValue(String(nextTextSize));
    const timeOptions = generalTab.locator('input[name="general-time-format"]');
    const initialTimeFormat = await generalTab.locator('input[name="general-time-format"]:checked').getAttribute('value');
    const nextTimeFormat = initialTimeFormat === 'h12' ? 'h23' : 'h12';
    await generalTab.locator(`input[name="general-time-format"][value="${nextTimeFormat}"]`).check();
    await expect(generalTab.locator(`input[name="general-time-format"][value="${nextTimeFormat}"]`)).toBeChecked();
    await expect(timeOptions).toHaveCount(2);
    const themePicker = generalTab.getByTestId('general-theme-picker');
    await expect(themePicker).toBeVisible();
    await expect(generalTab.locator('.chat-themes-picker')).toBeVisible();
    await expect(themePicker.locator('.theme-container')).not.toHaveCount(0);
    await expect(themePicker.locator('.theme-container.active')).toHaveCount(1);
    await expect(generalTab.getByTestId('general-chat-background')).toBeVisible();
    await expect(generalTab.getByTestId('general-power-saving')).toBeVisible();
    await closeCurrentTab(page);
    generalTab = await openGeneralSettings(page);
    await expect(generalTab.getByTestId('general-text-size-input')).toHaveValue(String(nextTextSize));
    await expect(generalTab.locator(`input[name="general-time-format"][value="${nextTimeFormat}"]`)).toBeChecked();
    await setRangeValue(page, initialTextSize);
    await generalTab.locator(`input[name="general-time-format"][value="${initialTimeFormat}"]`).check();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#page-chats')).toBeVisible();
    generalTab = await openGeneralSettings(page);
    await expect(generalTab.getByTestId('general-text-size-input')).toHaveValue(String(initialTextSize));
    await expect(generalTab.locator(`input[name="general-time-format"][value="${initialTimeFormat}"]`)).toBeChecked();
    expect(runtimeErrors).toEqual([]);
});
