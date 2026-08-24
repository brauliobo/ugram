import { expect, test } from './authenticatedFixtures';
const UGRAM_PRESETS = {
    swift: { value: 'swift', label: 'TelegramSwift' },
    tdesktop: { value: 'tdesktop', label: 'Telegram Desktop dense' }
};
const UGRAM_DENSITIES = {
    compact: { value: 'compact', label: 'Compact' },
    comfortable: { value: 'comfortable', label: 'Comfortable' }
};
const UGRAM_MOTIONS = {
    expressive: { value: 'expressive', label: 'Expressive' },
    reduced: { value: 'reduced', label: 'Reduced' }
};
async function openSettings(page) {
    const toolsButton = page.locator('#column-left .sidebar-tools-button');
    await expect(toolsButton).toBeVisible();
    await toolsButton.click();
    const menu = page.locator('.btn-menu.active');
    await expect(menu).toBeVisible();
    const settingsMenuItem = menu.locator('.btn-menu-item').filter({ hasText: /^Settings$/ });
    await expect(settingsMenuItem).toBeVisible();
    await settingsMenuItem.click();
    const settingsTab = page.locator('#column-left .settings-container:visible');
    await expect(settingsTab).toBeVisible();
    return settingsTab;
}
async function openUgramSettings(page, settingsTab) {
    const ugramRow = settingsTab.locator('.row').filter({ hasText: /^Ugram$/ });
    await expect(ugramRow).toBeVisible();
    await ugramRow.click();
    const ugramTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
        has: page.locator('.sidebar-header__title', { hasText: /^Ugram$/ })
    });
    await expect(ugramTab).toBeVisible();
    return ugramTab;
}
async function selectedRadioValue(tab, group) {
    return tab.locator(`input[name="input-radio-${group}"]:checked`).getAttribute('value');
}
function readReceiptsToggle(tab) {
    return tab.locator('.row').filter({ hasText: /^Hide read receipts$/ }).getByRole('checkbox');
}
async function waitForSelectedRadio(tab, group) {
    await expect.poll(() => selectedRadioValue(tab, group)).toMatch(/^(swift|tdesktop|compact|touch|webk|balanced|comfortable|reduced|expressive)$/);
    return selectedRadioValue(tab, group);
}
async function assertUgramSettings(tab, expected) {
    await expect(readReceiptsToggle(tab)).toBeChecked({ checked: expected.readReceipts });
    await expect(tab.getByRole('radio', { name: expected.preset.label, exact: true })).toBeChecked();
    await expect(tab.getByRole('radio', { name: expected.density.label, exact: true })).toBeChecked();
    await expect(tab.getByRole('radio', { name: expected.motion.label, exact: true })).toBeChecked();
}
async function readRootUx(page) {
    return page.evaluate(() => {
        const root = document.documentElement;
        return {
            preset: root.dataset.ugramUxPreset,
            density: root.dataset.ugramUxDensity,
            motion: root.dataset.ugramUxMotion
        };
    });
}
test('opens, changes, and persists the Ugram settings vertical', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    await expect.poll(() => page.evaluate(() => {
        var _a;
        const rootScope = window.rootScope;
        const myId = (_a = rootScope === null || rootScope === void 0 ? void 0 : rootScope.getMyId) === null || _a === void 0 ? void 0 : _a.call(rootScope);
        return typeof myId === 'number' && myId !== 0;
    })).toBe(true);
    let settingsTab = await openSettings(page);
    let ugramTab = await openUgramSettings(page, settingsTab);
    const readReceipts = readReceiptsToggle(ugramTab);
    await expect(readReceipts).toHaveCount(1);
    const initialReadReceipts = await readReceipts.isChecked();
    await readReceipts.click();
    const changedReadReceipts = !initialReadReceipts;
    await expect(readReceipts).toBeChecked({ checked: changedReadReceipts });
    const initialPreset = await waitForSelectedRadio(ugramTab, 'ugram-ux-preset');
    const initialDensity = await waitForSelectedRadio(ugramTab, 'ugram-ux-density');
    const initialMotion = await waitForSelectedRadio(ugramTab, 'ugram-ux-motion');
    const preset = initialPreset === UGRAM_PRESETS.tdesktop.value ? UGRAM_PRESETS.swift : UGRAM_PRESETS.tdesktop;
    const density = initialDensity === UGRAM_DENSITIES.compact.value ? UGRAM_DENSITIES.comfortable : UGRAM_DENSITIES.compact;
    const motion = initialMotion === UGRAM_MOTIONS.reduced.value ? UGRAM_MOTIONS.expressive : UGRAM_MOTIONS.reduced;
    const presetRadio = ugramTab.getByRole('radio', { name: preset.label, exact: true });
    const densityRadio = ugramTab.getByRole('radio', { name: density.label, exact: true });
    const motionRadio = ugramTab.getByRole('radio', { name: motion.label, exact: true });
    await presetRadio.check();
    await densityRadio.check();
    await motionRadio.check();
    await expect.poll(() => readRootUx(page)).toEqual({
        preset: preset.value,
        density: density.value,
        motion: motion.value
    });
    await ugramTab.locator('.sidebar-close-button').click();
    await expect(settingsTab).toBeVisible();
    ugramTab = await openUgramSettings(page, settingsTab);
    await assertUgramSettings(ugramTab, {
        readReceipts: changedReadReceipts,
        preset,
        density,
        motion
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#page-chats')).toBeVisible();
    await expect.poll(() => readRootUx(page)).toEqual({
        preset: preset.value,
        density: density.value,
        motion: motion.value
    });
    settingsTab = await openSettings(page);
    ugramTab = await openUgramSettings(page, settingsTab);
    await assertUgramSettings(ugramTab, {
        readReceipts: changedReadReceipts,
        preset,
        density,
        motion
    });
    expect(runtimeErrors).toEqual([]);
});
