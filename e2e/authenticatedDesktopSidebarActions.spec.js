import { expect, test } from './authenticatedFixtures';
test('desktop folder rail has no top menu and bottom toolbar preserves sidebar actions', async ({ authenticatedPage: page, runtimeErrors }) => {
    const isDesktopSwift = await page.evaluate(() => document.documentElement.classList.contains('is-ugram-ux-swift') && window.innerWidth > 925);
    if (!isDesktopSwift) {
        test.skip(true, 'The desktop folder rail is not visible at this viewport');
    }
    await expect(page.locator('#folders-sidebar')).toBeVisible();
    await expect(page.locator('#folders-sidebar .folders-sidebar__menu-button.is-first')).toHaveCount(0);
    const bottomBar = page.locator('.ugram-sidebar-bottom-bar');
    await expect(bottomBar).toBeVisible();
    await expect(bottomBar.getByRole('button', { name: 'Contacts' })).toBeVisible();
    await expect(bottomBar.getByRole('button', { name: 'Calls' })).toBeVisible();
    await expect(bottomBar.getByRole('button', { name: 'Chats' })).toBeVisible();
    await expect(bottomBar.getByRole('button', { name: 'Settings' })).toBeVisible();
    const moreButton = page.getByTestId('desktop-sidebar-more');
    await expect(moreButton).toBeVisible();
    await moreButton.click();
    const menu = page.locator('.btn-menu.active');
    await expect(menu).toBeVisible();
    for (const label of ['Saved Messages', 'Archived Chats', 'My Stories', 'Contacts', 'Settings']) {
        await expect(menu.getByRole('button').filter({ hasText: label })).toBeVisible();
    }
    await menu.locator('.btn-menu-item.settings').click();
    await expect(page.getByTestId('settings-overview')).toBeVisible();
    await expect(page.locator('.btn-menu.active')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
test('desktop bottom toolbar opens Contacts without using the rail menu', async ({ authenticatedPage: page, runtimeErrors }) => {
    const isDesktopSwift = await page.evaluate(() => document.documentElement.classList.contains('is-ugram-ux-swift') && window.innerWidth > 925);
    if (!isDesktopSwift) {
        test.skip(true, 'The desktop bottom navigation is not visible at this viewport');
    }
    await page.locator('.ugram-sidebar-bottom-bar').getByRole('button', { name: 'Contacts' }).click();
    await expect(page.getByTestId('contacts-tab')).toBeVisible();
    expect(runtimeErrors).toEqual([]);
});
