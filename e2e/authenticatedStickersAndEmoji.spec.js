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
async function openStickersAndEmoji(page, settingsTab) {
    await settingsTab.getByTestId('settings-row-stickers').click();
    const stickersTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.getByTestId('stickers-emoji-settings')
    });
    await expect(stickersTab).toBeVisible();
    return stickersTab;
}
async function closeCurrentTab(page) {
    await page.locator('#column-left .sidebar-slider-item:visible .sidebar-close-button').click();
}
test('opens and persists the Stickers and Emoji settings vertical', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    let settingsTab = await openSettings(page);
    let stickersTab = await openStickersAndEmoji(page, settingsTab);
    const stickersRoot = stickersTab.getByTestId('stickers-emoji-settings');
    const loopToggle = stickersTab.getByTestId('stickers-loop');
    const predictionToggle = stickersTab.getByTestId('stickers-emoji-prediction');
    const bigEmojiToggle = stickersTab.getByTestId('stickers-big-emoji');
    const dynamicPackOrderToggle = stickersTab.getByTestId('stickers-dynamic-pack-order');
    await expect(stickersRoot).toHaveAttribute('dir', /^(ltr|rtl)$/);
    await expect(stickersRoot).toHaveAttribute('data-stickers-load-error', 'false');
    await expect(stickersTab.getByTestId('stickers-installed-list')).toBeVisible();
    await expect(stickersTab.getByTestId('stickers-quick-reaction')).toBeVisible();
    const toggles = [loopToggle, predictionToggle, bigEmojiToggle, dynamicPackOrderToggle];
    const originalValues = await Promise.all(toggles.map((toggle) => toggle.isChecked()));
    for (const [index, toggle] of toggles.entries()) {
        await toggle.click();
        await expect(toggle).toBeChecked({ checked: !originalValues[index] });
    }
    await stickersTab.getByTestId('stickers-suggestion').click();
    const suggestionMenu = page.locator('.btn-menu.active');
    await expect(suggestionMenu).toBeVisible();
    await suggestionMenu.locator('.btn-menu-item').filter({ hasText: 'My Sets' }).click();
    await expect(stickersTab.getByTestId('stickers-suggestion')).toContainText('My Sets');
    await stickersTab.getByTestId('stickers-quick-reaction').click();
    const quickReactionTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.getByTestId('quick-reaction-settings')
    });
    await expect(quickReactionTab).toBeVisible();
    await closeCurrentTab(page);
    await expect(stickersRoot).toBeVisible();
    const installedSets = stickersTab.locator('[data-testid^="stickers-installed-set-"]');
    if (await installedSets.count()) {
        await installedSets.first().click();
        await expect(page.locator('.popup-container:visible').last()).toBeVisible();
        await page.keyboard.press('Escape');
    }
    await closeCurrentTab(page);
    settingsTab = await openSettings(page);
    stickersTab = await openStickersAndEmoji(page, settingsTab);
    for (const [index, toggle] of [
        stickersTab.getByTestId('stickers-loop'),
        stickersTab.getByTestId('stickers-emoji-prediction'),
        stickersTab.getByTestId('stickers-big-emoji'),
        stickersTab.getByTestId('stickers-dynamic-pack-order')
    ].entries()) {
        await expect(toggle).toBeChecked({ checked: !originalValues[index] });
    }
    await closeCurrentTab(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#page-chats')).toBeVisible();
    settingsTab = await openSettings(page);
    stickersTab = await openStickersAndEmoji(page, settingsTab);
    for (const [index, toggle] of [
        stickersTab.getByTestId('stickers-loop'),
        stickersTab.getByTestId('stickers-emoji-prediction'),
        stickersTab.getByTestId('stickers-big-emoji'),
        stickersTab.getByTestId('stickers-dynamic-pack-order')
    ].entries()) {
        await expect(toggle).toBeChecked({ checked: !originalValues[index] });
        if ((await toggle.isChecked()) !== originalValues[index])
            await toggle.click();
    }
    await closeCurrentTab(page);
    expect(runtimeErrors).toEqual([]);
});
