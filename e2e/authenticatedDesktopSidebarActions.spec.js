import {expect, test} from './authenticatedFixtures';
test('desktop folder rail has no top menu and bottom toolbar preserves sidebar actions', async({authenticatedPage: page, runtimeErrors}) => {
    const isDesktopSwift = await page.evaluate(() => document.documentElement.classList.contains('is-ugram-ux-swift') && window.innerWidth > 925);
    if(!isDesktopSwift) {
        test.skip(true, 'The desktop folder rail is not visible at this viewport');
    }
    await expect(page.locator('#folders-sidebar')).toBeVisible();
    await expect(page.locator('#folders-sidebar .folders-sidebar__menu-button.is-first')).toHaveCount(0);
    const bottomBar = page.locator('.ugram-sidebar-bottom-bar');
    await expect(bottomBar).toBeVisible();
    await expect(bottomBar.getByRole('button').nth(0)).toHaveAttribute('aria-label', 'Contacts');
    await expect(bottomBar.getByRole('button').nth(1)).toHaveAttribute('aria-label', 'Calls');
    await expect(bottomBar.getByRole('button').nth(2)).toHaveAttribute('aria-label', 'Chats');
    await expect(bottomBar.getByRole('button').nth(3)).toHaveAttribute('aria-label', 'Settings');
    await expect(bottomBar.getByRole('button').nth(4)).toHaveAttribute('aria-label', 'More');
    await expect(bottomBar.getByRole('button', {name: 'Chats'})).toHaveAttribute('aria-current', 'page');
    const moreButton = page.getByTestId('desktop-sidebar-more');
    await expect(moreButton).toBeVisible();
    await moreButton.click();
    const menu = page.locator('.btn-menu.active');
    await expect(menu).toBeVisible();
    for(const label of ['Saved Messages', 'Archived Chats', 'My Stories', 'Contacts', 'Settings']) {
        await expect(menu.getByRole('button').filter({hasText: label})).toBeVisible();
    }
    await menu.locator('.btn-menu-item.settings').click();
    await expect(page.getByTestId('settings-overview')).toBeVisible();
    await expect(bottomBar.getByRole('button', {name: 'Settings'})).toHaveAttribute('aria-current', 'page');
    await expect(bottomBar.locator('.ugram-sidebar-bottom-bar__button.is-selected')).toHaveCount(1);
    await expect(page.locator('.btn-menu.active')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
test('desktop bottom toolbar opens Contacts without using the rail menu', async({authenticatedPage: page, runtimeErrors}) => {
    const isDesktopSwift = await page.evaluate(() => document.documentElement.classList.contains('is-ugram-ux-swift') && window.innerWidth > 925);
    if(!isDesktopSwift) {
        test.skip(true, 'The desktop bottom navigation is not visible at this viewport');
    }
    await page.locator('.ugram-sidebar-bottom-bar').getByRole('button', {name: 'Contacts'}).click();
    await expect(page.getByTestId('contacts-tab')).toBeVisible();
    await expect(page.locator('.ugram-sidebar-bottom-bar').getByRole('button', {name: 'Contacts'})).toHaveAttribute('aria-current', 'page');
    expect(runtimeErrors).toEqual([]);
});

test('moves navigation ownership between the desktop toolbar and tablet header', async({authenticatedPage: page, runtimeErrors}) => {
    const bottomBar = page.locator('.ugram-sidebar-bottom-bar');
    const headerMenu = page.locator('#column-left .main-search-sidebar-header .btn-menu-toggle').first();
    await page.setViewportSize({width: 925, height: 800});
    await expect(bottomBar).toBeHidden();
    await expect(bottomBar).toHaveAttribute('aria-hidden', 'true');
    await expect(headerMenu).toHaveClass(/sidebar-tools-button/);

    await page.setViewportSize({width: 1280, height: 800});
    await expect(bottomBar).toBeVisible();
    await expect(bottomBar).toHaveAttribute('aria-hidden', 'false');
    await expect(headerMenu).not.toHaveClass(/sidebar-tools-button/);
    expect(runtimeErrors).toEqual([]);
});
