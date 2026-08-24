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
async function openSpeakersAndCamera(page, settingsTab) {
    const row = settingsTab.locator('.row').filter({ hasText: /^Speakers and Camera$/ });
    await expect(row).toBeVisible();
    await row.click();
    const tab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.getByTestId('speakers-camera-settings')
    });
    await expect(tab).toBeVisible();
    await expect(tab.getByTestId('speakers-camera-output')).toBeVisible();
    return tab;
}
async function closeTab(tab) {
    await tab.locator('.sidebar-close-button').click();
}
async function saveDevicePopup(page) {
    const popup = page.locator('.rtmp-output-popup:visible');
    await expect(popup).toBeVisible();
    const options = popup.locator('input[type="radio"]');
    const optionCount = await options.count();
    expect(optionCount).toBeGreaterThan(0);
    const option = options.nth(optionCount > 1 ? 1 : 0);
    await option.check();
    const selectedValue = await option.getAttribute('value') || '';
    await popup.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(popup).toHaveCount(0);
    return selectedValue;
}
async function assertSavedDevice(page, expectedValue) {
    const popup = page.locator('.rtmp-output-popup:visible');
    await expect(popup).toBeVisible();
    await expect(popup.locator('input[type="radio"]:checked')).toHaveAttribute('value', expectedValue);
    await popup.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(popup).toHaveCount(0);
}
test('opens, exercises, and persists the Speakers and Camera settings vertical', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    let settingsTab = await openSettings(page);
    let callSettings = await openSpeakersAndCamera(page, settingsTab);
    const selectedDevices = {};
    for (const testId of [
        'speakers-camera-output',
        'speakers-camera-microphone',
        'speakers-camera-camera'
    ]) {
        await callSettings.getByTestId(testId).click();
        selectedDevices[testId] = await saveDevicePopup(page);
    }
    const acceptCalls = callSettings.getByTestId('speakers-camera-accept-calls');
    await expect(acceptCalls).toHaveCount(1);
    const initialAcceptCalls = await acceptCalls.isChecked();
    await acceptCalls.click();
    await expect(acceptCalls).toBeChecked({ checked: !initialAcceptCalls });
    await acceptCalls.click();
    await expect(acceptCalls).toBeChecked({ checked: initialAcceptCalls });
    await closeTab(callSettings);
    callSettings = await openSpeakersAndCamera(page, settingsTab);
    for (const testId of Object.keys(selectedDevices)) {
        await callSettings.getByTestId(testId).click();
        await assertSavedDevice(page, selectedDevices[testId]);
    }
    await expect(callSettings.getByTestId('speakers-camera-accept-calls')).toBeChecked({ checked: initialAcceptCalls });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#page-chats')).toBeVisible();
    settingsTab = await openSettings(page);
    callSettings = await openSpeakersAndCamera(page, settingsTab);
    for (const testId of Object.keys(selectedDevices)) {
        await callSettings.getByTestId(testId).click();
        await assertSavedDevice(page, selectedDevices[testId]);
    }
    await expect(callSettings.getByTestId('speakers-camera-accept-calls')).toBeChecked({ checked: initialAcceptCalls });
    expect(runtimeErrors).toEqual([]);
});
