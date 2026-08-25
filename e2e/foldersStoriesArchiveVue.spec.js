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
    await page.getByTestId('chat-folder-7').locator('.folder-category-button').click();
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
test('Vue My Stories reconciles live collections, actions, viewer targets, pagination, and keyboard access', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await mount(page, 'mountMyStoriesE2E');
    await expect(page.getByTestId('my-stories-loading')).toBeVisible();
    await page.evaluate(() => window.__foldersStoriesArchiveVueE2E.resolveSuccess());
    await expect(page.getByTestId('my-stories-tab')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByRole('grid', { name: 'Posted Stories' })).toBeVisible();
    await page.evaluate(() => {
        const state = window.__foldersStoriesArchiveVueE2E;
        state.liveAdd();
        state.liveUpdate();
        state.liveDelete();
    });
    await expect(page.getByTestId('my-story-3')).toHaveCount(0);
    await page.getByTestId('my-story-4').click();
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E.viewerTarget)).toEqual({ id: 4, index: 1, neighbors: [2, 4] });
    await page.getByTestId('my-stories-load-more').click();
    await expect(page.getByTestId('my-story-1')).toBeVisible();
    await page.getByTestId('my-story-4').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('my-story-1')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.getByRole('toolbar')).toBeVisible();
    await page.getByTestId('my-stories-pin').click();
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E.pinned)).toEqual({ ids: [1], pinned: true });
    await page.getByTestId('my-story-4').focus();
    await page.keyboard.press('Space');
    await page.getByTestId('my-stories-move').click();
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E.moved)).toEqual({ ids: [4], pinned: false });
    await page.getByTestId('my-story-2').focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('Delete');
    await expect.poll(() => page.evaluate(() => ({
        count: window.__foldersStoriesArchiveVueE2E.confirmCount,
        ids: window.__foldersStoriesArchiveVueE2E.deletePayload
    }))).toEqual({ count: 1, ids: [2] });
    await page.evaluate(() => window.__foldersStoriesArchiveVueE2E.destroy());
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E)).toBeUndefined();
    expect(runtimeErrors).toEqual([]);
});
test('Vue My Stories shows known empty and retryable error states', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await mount(page, 'mountMyStoriesEmptyE2E');
    await expect(page.getByTestId('my-stories-empty')).toBeVisible();
    await page.evaluate(() => window.__foldersStoriesArchiveVueE2E.destroy());
    await mount(page, 'mountMyStoriesErrorE2E');
    await expect(page.getByTestId('my-stories-error')).toBeVisible();
    await page.getByTestId('my-stories-retry').click();
    await expect(page.getByTestId('my-story-1')).toBeVisible();
    await page.evaluate(() => window.__foldersStoriesArchiveVueE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});
test('native story viewer exposes accessible navigation, keyboard controls, and cleanup', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await mount(page, 'mountStoryViewerE2E');
    await expect(page.getByTestId('story-viewer')).toBeVisible();
    await expect(page.getByTestId('story-viewer-media')).toContainText('story media');
    await expect(page.getByTestId('story-viewer-next')).toBeEnabled();
    await expect(page.getByTestId('story-viewer-previous')).toBeEnabled();
    await page.getByTestId('story-viewer-next').click();
    await expect(page.getByTestId('story-viewer-counter')).toContainText('3 / 3');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('story-viewer-counter')).toContainText('2 / 3');
    await page.keyboard.press('Escape');
    await expect.poll(() => page.evaluate(() => window.__foldersStoriesArchiveVueE2E.closed)).toBe(1);
    await page.evaluate(() => window.__foldersStoriesArchiveVueE2E.destroy());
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

test('native archive dialog keeps its row contract across updates and cleanup', async({page, runtimeErrors}) => {
    await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
    await page.evaluate(async() => {
        const {mountArchiveDialogE2E} = await import('/src/components/archiveDialog/archiveDialogE2eHarness.js');
        mountArchiveDialogE2E();
    });
    await expect(page.getByTestId('native-archive-dialog')).toBeVisible();
    await page.evaluate(() => document.querySelector('[data-testid="native-archive-dialog"] .archive-dialog-media').click());
    await expect.poll(() => page.evaluate(() => window.__archiveDialogE2E.openedStories)).toBe(1);
    await page.evaluate(() => window.__archiveDialogE2E.update());
    await expect(page.locator('[data-testid="native-archive-dialog"] .archive-dialog-subtitle span')).toHaveCount(2);
    await page.evaluate(() => window.__archiveDialogE2E.destroy());
    await expect(page.getByTestId('native-archive-dialog')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
