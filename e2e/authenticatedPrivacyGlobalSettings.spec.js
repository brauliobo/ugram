import { expect, test } from './authenticatedFixtures';
async function openPrivacy(page) {
    await page.locator('#column-left .sidebar-tools-button').click();
    await page.locator('.btn-menu.active').locator('.btn-menu-item.settings').click();
    const settingsTab = page.locator('#column-left .settings-container:visible');
    await expect(settingsTab.getByTestId('settings-overview')).toBeVisible();
    await settingsTab.getByTestId('settings-row-privacy').click();
    const privacyTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.locator('.privacy-navigation-container')
    });
    await expect(privacyTab.locator('.privacy-navigation-container')).toBeVisible();
    return privacyTab;
}
async function openLeaf(page, privacyTab, title, testId) {
    await privacyTab.locator('.privacy-navigation-container .row').filter({ hasText: title }).click();
    const leaf = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.getByTestId(testId)
    });
    await expect(leaf.getByTestId(testId)).toHaveAttribute('data-ready', 'true');
    return leaf;
}
async function closeCurrentTab(page) {
    await page.locator('#column-left .sidebar-slider-item:visible .sidebar-close-button').click();
}
test('migrated last-seen and gifts leaves preserve controls without runtime errors', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    let privacyTab = await openPrivacy(page);
    let lastSeen = await openLeaf(page, privacyTab, 'Last Seen & Online', 'privacy-tab-last-seen');
    const lastSeenRadio = lastSeen.locator('input[name="privacy-last-seen-last-seen"]:checked');
    const originalLastSeen = await lastSeenRadio.inputValue();
    if (originalLastSeen !== '0') {
        await lastSeen.getByTestId('privacy-option-last-seen-0').click();
        await expect(lastSeen.locator('input[name="privacy-last-seen-last-seen"][value="0"]')).toBeChecked();
    }
    const hideReadTime = lastSeen.getByTestId('privacy-last-seen-hide-read-time').locator('input');
    await expect(hideReadTime).toBeVisible();
    const originalHideReadTime = await hideReadTime.isChecked();
    await hideReadTime.setChecked(!originalHideReadTime);
    await closeCurrentTab(page);
    privacyTab = await openPrivacy(page);
    lastSeen = await openLeaf(page, privacyTab, 'Last Seen & Online', 'privacy-tab-last-seen');
    await expect(lastSeen.getByTestId('privacy-last-seen-hide-read-time').locator('input')).toBeChecked({ checked: !originalHideReadTime });
    await lastSeen.getByTestId('privacy-last-seen-hide-read-time').locator('input').setChecked(originalHideReadTime);
    if (originalLastSeen !== '0')
        await lastSeen.getByTestId(`privacy-option-last-seen-${originalLastSeen}`).click();
    await closeCurrentTab(page);
    privacyTab = await openPrivacy(page);
    const gifts = await openLeaf(page, privacyTab, 'Who can send me gifts?', 'privacy-tab-gifts');
    const limitedGift = gifts.getByTestId('privacy-gifts-type-disallow_limited_stargifts').locator('input');
    const showGiftIcon = gifts.getByTestId('privacy-gifts-show-icon').locator('input');
    const originalLimited = await limitedGift.isChecked();
    const originalIcon = await showGiftIcon.isChecked();
    await limitedGift.setChecked(!originalLimited);
    await showGiftIcon.setChecked(!originalIcon);
    await closeCurrentTab(page);
    privacyTab = await openPrivacy(page);
    const reopenedGifts = await openLeaf(page, privacyTab, 'Who can send me gifts?', 'privacy-tab-gifts');
    await expect(reopenedGifts.getByTestId('privacy-gifts-type-disallow_limited_stargifts').locator('input')).toBeChecked({ checked: !originalLimited });
    await expect(reopenedGifts.getByTestId('privacy-gifts-show-icon').locator('input')).toBeChecked({ checked: !originalIcon });
    await reopenedGifts.getByTestId('privacy-gifts-type-disallow_limited_stargifts').locator('input').setChecked(originalLimited);
    await reopenedGifts.getByTestId('privacy-gifts-show-icon').locator('input').setChecked(originalIcon);
    await closeCurrentTab(page);
    expect(runtimeErrors).toEqual([]);
});
