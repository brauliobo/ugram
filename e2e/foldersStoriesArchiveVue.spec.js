import { expect, test } from './fixtures';
async function mount(page, moduleName) {
    await page.evaluate(async (name) => {
    const harnessPath = '/src/vue/settings/foldersStoriesArchiveE2eHarness.js';
        const module = await import(harnessPath);
        module[name]();
    }, moduleName);
}
test('migrated chat folders list and suggested-folder flow stay deterministic', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await mount(page, 'mountChatFoldersE2E');
    await expect(page.getByTestId('chat-folders-tab')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('chat-folder-7')).toContainText('Work');
    await expect(page.getByTestId('chat-folder-suggested-8')).toBeVisible();
    await page.getByTestId('chat-folder-suggested-8').getByTestId('chat-folder-add-suggested').click();
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E.suggestedAdded)).toBe(1);
    await expect(page.getByTestId('chat-folder-suggested-8')).toHaveCount(0);
    await page.getByTestId('chat-folder-7').locator('button').click();
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E.openedFolder)).toBe(7);
    await page.evaluate(() => window.__foldersStoriesArchiveVueE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});
test('migrated folder editor validates and saves through the manager boundary', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await mount(page, 'mountEditFolderE2E');
    await expect(page.getByTestId('edit-folder-tab')).toHaveAttribute('data-ready', 'true');
    await page.getByTestId('edit-folder-name').fill('Work updated');
    await page.getByTestId('edit-folder-category-groups').click();
    await page.getByTestId('edit-folder-save').click();
    await expect.poll(() => page.evaluate(() => {
        var _a;
        const state = window.__foldersStoriesArchiveVueE2E;
        return { title: (_a = state.savedFilter) === null || _a === void 0 ? void 0 : _a.title.text, closed: state.closed };
    })).toEqual({ title: 'Work updated', closed: 1 });
    await page.evaluate(() => window.__foldersStoriesArchiveVueE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});
test('migrated stories tab exposes profile actions without Telegram credentials', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await mount(page, 'mountMyStoriesE2E');
    await expect(page.getByTestId('my-stories-tab')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('stories-profile-list')).toBeVisible();
    await page.getByTestId('my-stories-menu').click();
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E.archiveOpened)).toBe(1);
    await page.evaluate(() => window.__foldersStoriesArchiveVueE2E.destroy());
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E)).toBeUndefined();
    expect(runtimeErrors).toEqual([]);
});
test('migrated archive tab switches filters and exposes accessible archive actions', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await mount(page, 'mountArchivedE2E');
    await expect(page.getByTestId('archived-tab')).toHaveAttribute('data-ready', 'true');
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E.activeFilter)).toBe(1);
    await page.getByTestId('archived-menu').click();
    await expect(page.getByTestId('archived-menu')).toHaveAttribute('aria-expanded', 'true');
    await page.getByTestId('archived-mark-read').click();
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E.markedRead)).toBe(1);
    await page.getByTestId('archived-menu').click();
    await page.getByTestId('archived-open-settings').click();
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E.settingsOpened)).toBe(1);
    await page.evaluate(() => window.__foldersStoriesArchiveVueE2E.destroy());
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E)).toBeUndefined();
    expect(runtimeErrors).toEqual([]);
});
