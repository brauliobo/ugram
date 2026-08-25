import {expect, test} from './authenticatedFixtures';
test('renders the tdesktop-style forward/share surface with its connected regions', async({authenticatedPage: page, runtimeErrors}) => {
    await page.evaluate(async(modulePath) => {
        const {showForwardShareModalE2E} = await import(modulePath);
        showForwardShareModalE2E();
    }, '/src/components/popups/forwardE2eHarness.js');
    const modal = page.locator('.popup-forward.active');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.popup-title')).toHaveText(/Share to/i);
    await expect(modal.getByTestId('forward-share-search')).toBeVisible();
    await expect(modal.locator('.selector-search .selector-user')).toHaveCount(0);
    await expect(modal.getByTestId('forward-share-folder-filters')).toBeAttached();
    await expect(modal.getByTestId('forward-share-recipient-list')).toBeVisible();
    const search = modal.getByTestId('forward-share-search');
    const folders = modal.getByTestId('forward-share-folder-filters');
    const recipients = modal.getByTestId('forward-share-recipient-list');
    const [searchBox, foldersBox, recipientsBox] = await Promise.all([
        search.boundingBox(),
        folders.boundingBox(),
        recipients.boundingBox()
    ]);
    expect(await search.evaluate((element, folder) => !!(element.compareDocumentPosition(folder) & Node.DOCUMENT_POSITION_FOLLOWING), await folders.elementHandle())).toBe(true);
    if(foldersBox) {
        expect(foldersBox.y).toBeGreaterThanOrEqual(searchBox.y + searchBox.height - 1);
        expect(recipientsBox.y).toBeGreaterThanOrEqual(foldersBox.y + foldersBox.height - 1);
    }
    else {
        expect(recipientsBox.y).toBeGreaterThanOrEqual(searchBox.y + searchBox.height - 1);
    }
    await expect(modal.locator('.selector-recipient-grid-card')).toHaveCount(1);
    await expect(modal.locator('.selector-recipient-grid-avatar')).toBeVisible();
    const grid = modal.locator('.recipient-grid .chatlist');
    expect((await grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns)).split(' ')).toHaveLength(4);
    const avatar = modal.locator('.selector-recipient-grid-avatar').first();
    const avatarContainer = modal.locator('.selector-recipient-grid-avatar-container').first();
    const [avatarBox, avatarContainerBox] = await Promise.all([avatar.boundingBox(), avatarContainer.boundingBox()]);
    expect(Math.abs(avatarBox.width - avatarContainerBox.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(avatarBox.height - avatarContainerBox.height)).toBeLessThanOrEqual(1);
    const avatarContent = avatar.locator('.avatar-photo, .avatar-abbreviation, .avatar-icon-saved').first();
    const avatarContentBox = await avatarContent.boundingBox();
    expect(Math.abs((avatarContentBox.x + avatarContentBox.width / 2) - (avatarBox.x + avatarBox.width / 2))).toBeLessThanOrEqual(1);
    expect(Math.abs((avatarContentBox.y + avatarContentBox.height / 2) - (avatarBox.y + avatarBox.height / 2))).toBeLessThanOrEqual(1);
    await expect(modal.locator('.popup-footer')).toBeVisible();
    const recipient = modal.locator('.selector-recipient-grid-card').first();
    await expect(recipient.locator('input[type="checkbox"]')).not.toBeChecked();
    await recipient.focus();
    await page.keyboard.press('Enter');
    await expect(recipient.locator('input[type="checkbox"]')).toBeChecked();
    await expect(recipient.locator('.selector-recipient-grid-selection')).toBeVisible();
    await expect(recipient).toHaveAttribute('aria-pressed', 'true');
    await expect(modal.getByRole('button', {name: /Send/i})).toBeVisible();
    await recipient.click();
    await expect(recipient.locator('input[type="checkbox"]')).not.toBeChecked();
    await expect(recipient.locator('.selector-recipient-grid-selection')).not.toBeVisible();
    await expect(recipient).toHaveAttribute('aria-pressed', 'false');
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('button', {name: 'Close'})).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});

for(const viewport of [
    {name: 'phone', width: 390, height: 844},
    {name: 'tablet', width: 820, height: 1180}
]) {
    test(`keeps the connected four-column picker usable on ${viewport.name}`, async({authenticatedPage: page, runtimeErrors}) => {
        await page.setViewportSize({width: viewport.width, height: viewport.height});
        await page.evaluate(async(modulePath) => {
            const {showForwardShareModalE2E} = await import(modulePath);
            showForwardShareModalE2E();
        }, '/src/components/popups/forwardE2eHarness.js');
        const modal = page.locator('.popup-forward.active');
        await expect(modal).toBeVisible();
        const modalBox = await modal.locator('.popup-container').boundingBox();
        expect(modalBox.x).toBeGreaterThanOrEqual(0);
        expect(modalBox.y).toBeGreaterThanOrEqual(0);
        expect(modalBox.x + modalBox.width).toBeLessThanOrEqual(viewport.width);
        expect(modalBox.y + modalBox.height).toBeLessThanOrEqual(viewport.height);
        const columns = await modal.locator('.recipient-grid .chatlist').evaluate((element) => getComputedStyle(element).gridTemplateColumns);
        expect(columns.split(' ')).toHaveLength(4);
        await modal.getByRole('button', {name: 'Close'}).click();
        await expect(modal).toHaveCount(0);
        expect(runtimeErrors).toEqual([]);
    });
}
