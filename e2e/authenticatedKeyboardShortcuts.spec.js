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
async function openKeyboardShortcuts(page) {
    const settingsTab = await openSettings(page);
    await settingsTab.getByTestId('settings-row-keyboard').click();
    const keyboardTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.getByTestId('keyboard-shortcuts')
    });
    await expect(keyboardTab).toBeVisible();
    return keyboardTab;
}
test('opens Keyboard Shortcuts, changes Send, and stays runtime-error free', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    const keyboardTab = await openKeyboardShortcuts(page);
    await expect(keyboardTab.getByTestId('keyboard-shortcuts-section-formatting')).toContainText('Formatting');
    await expect(keyboardTab.getByTestId('keyboard-shortcut-row-bold').locator('.kbd')).toHaveCount(2);
    await expect(keyboardTab.getByTestId('keyboard-shortcuts-section-chat')).toContainText('Edit last message');
    await expect(keyboardTab.getByTestId('keyboard-shortcuts-section-other')).toContainText(/Lock by passcode|passcode/);
    const sendSelect = keyboardTab.getByTestId('keyboard-shortcut-send-select');
    const initialValue = await sendSelect.getAttribute('data-value');
    const nextValue = initialValue === 'enter' ? 'ctrlEnter' : 'enter';
    await sendSelect.click();
    await page.locator(`.standard-select-menu [data-value="${nextValue}"]`).click();
    await expect(sendSelect).toHaveAttribute('data-value', nextValue);
    const newLineKeys = keyboardTab.getByTestId('keyboard-shortcut-row-new-line').locator('.kbd');
    await expect(newLineKeys).toHaveCount(nextValue === 'enter' ? 2 : 1);
    await expect(newLineKeys.last()).toHaveText(nextValue === 'enter' ? /Enter|↵/ : /Enter|↵/);
    await sendSelect.click();
    await page.locator(`.standard-select-menu [data-value="${initialValue}"]`).click();
    await expect(sendSelect).toHaveAttribute('data-value', initialValue);
    expect(runtimeErrors).toEqual([]);
});
