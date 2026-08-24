import { expect, test } from './fixtures';
test('migrates forum-topic creation with validation, manager save, navigation, and cleanup', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountEditTopicE2E } = await import(modulePath);
        mountEditTopicE2E();
    }, '/src/vue/settings/editTopicE2eHarness.js');
    await expect(page.getByTestId('edit-topic-tab')).toBeVisible();
    await expect(page.getByTestId('edit-topic-save')).toBeHidden();
    await page.getByTestId('edit-topic-name').fill('Announcements');
    await expect(page.getByTestId('edit-topic-save')).toBeVisible();
    await page.getByTestId('edit-topic-save').click();
    await expect.poll(() => page.evaluate(() => window.__editTopicVueE2E.created)).toEqual({
        peerId: 11,
        iconColor: 7322096,
        iconEmojiId: undefined,
        title: 'Announcements'
    });
    await expect.poll(() => page.evaluate(() => window.__editTopicVueE2E.opened)).toEqual({ peerId: 11, threadId: 19 });
    await expect.poll(() => page.evaluate(() => window.__editTopicVueE2E.closed)).toBe(1);
    await page.evaluate(() => window.__editTopicVueE2E.destroy());
    await expect(page.locator('.edit-topic-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
