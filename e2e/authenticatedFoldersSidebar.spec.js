import { expect, test } from './authenticatedFixtures';
test('renders the Vue folders sidebar, selects a folder, and stays runtime-error free', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    const sidebar = page.locator('#folders-sidebar');
    if (!(await sidebar.isVisible())) {
        test.skip(true, 'The authorized account does not expose the vertical folders sidebar');
    }
    const folderItems = sidebar.locator('.folders-sidebar__folder-item[data-filter-id]');
    await expect(sidebar.getByTestId('folders-sidebar-list')).toBeVisible();
    await expect(folderItems).not.toHaveCount(0);
    await expect(sidebar.locator('.folders-sidebar__folder-item--selected')).toHaveCount(1);
    const allChatsItem = sidebar.getByTestId('folder-item-0');
    await expect(allChatsItem).toBeVisible();
    await expect(allChatsItem.locator('.folders-sidebar__folder-item-icon.tgico')).toBeVisible();
    await expect(allChatsItem.locator('.folders-sidebar__folder-item-icon.tgico')).not.toHaveText('');
    const usesSwiftDesktopRail = await page.evaluate(() => document.documentElement.classList.contains('is-ugram-ux-swift') &&
        window.innerWidth > 925);
    if (usesSwiftDesktopRail) {
        await expect(page.locator('body')).not.toHaveClass(/has-horizontal-folders/);
        await expect(page.locator('.folders-tabs-scrollable')).toBeHidden();
    }
    const unselectedItem = sidebar.locator('.folders-sidebar__folder-item[data-filter-id]:not(.folders-sidebar__folder-item--selected)').first();
    if (!(await unselectedItem.count())) {
        test.skip(true, 'The authorized account has only one visible folder');
    }
    await unselectedItem.click();
    await expect(unselectedItem).toHaveClass(/folders-sidebar__folder-item--selected/);
    expect(runtimeErrors).toEqual([]);
});
