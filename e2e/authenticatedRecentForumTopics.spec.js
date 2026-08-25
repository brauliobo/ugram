import { expect, test } from './authenticatedFixtures';
test('renders recent forum topics in order and refreshes unread state', async ({ authenticatedPage: page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountRecentForumTopicsE2E } = await import(modulePath);
        await mountRecentForumTopicsE2E();
    }, '/src/components/wrappers/recentForumTopicsE2eHarness.js');
    const topics = page.locator('[data-testid="dialog-recent-topics"] .dialog-recent-topic');
    await expect(topics).toHaveCount(3);
    await expect(page.locator('[data-testid="forum-parent-row"] [data-testid="dialog-recent-topics"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="forum-topic-list"] [data-testid="dialog-recent-topics"]')).toHaveCount(0);
    const topicRows = page.locator('[data-testid="forum-topic-row"]');
    await expect(topicRows).toHaveCount(3);
    for (let index = 0; index < 3; ++index) {
        await expect(topicRows.nth(index).locator('.topic-icon')).toHaveCount(1);
    }
    await expect(topics.nth(0)).toHaveAttribute('data-topic-id', '2');
    await expect(topics.nth(1)).toHaveAttribute('data-topic-id', '3');
    await expect(topics.nth(2)).toHaveAttribute('data-topic-id', '1');
    await expect(topics.nth(2)).toHaveClass(/is-unread/);
    await page.evaluate(async () => {
        await window.__recentForumTopicsE2E.update([
            { id: 1, title: 'Announcements', date: 10 },
            { id: 2, title: 'Chat Geral', date: 20 },
            { id: 3, title: 'Questions', date: 30, unread: 2 }
        ]);
    });
    await expect(topics.nth(0)).toHaveAttribute('data-topic-id', '3');
    await expect(topics.nth(0)).toHaveClass(/is-unread/);
    await expect(topics.nth(2)).not.toHaveClass(/is-unread/);
    await topics.nth(1).click();
    await expect.poll(() => page.evaluate(() => window.__recentForumTopicsE2E.getNavigationEvents())).toEqual([
        'topics',
        'conversation:2'
    ]);
    await topicRows.nth(2).click();
    await expect.poll(() => page.evaluate(() => window.__recentForumTopicsE2E.getNavigationEvents())).toEqual([
        'topics',
        'conversation:2',
        'direct:1'
    ]);
    await page.evaluate(() => {
        window.__recentForumTopicsE2E.resetNavigationEvents();
        window.__recentForumTopicsE2E.setTwoPane(false);
    });
    await page.locator('[data-testid="forum-parent-row"]').click({ position: { x: 1, y: 1 } });
    await expect.poll(() => page.evaluate(() => window.__recentForumTopicsE2E.getNavigationEvents())).toEqual(['topics']);
    await page.evaluate(() => window.__recentForumTopicsE2E.finishTopicList());
    await page.evaluate(() => window.__recentForumTopicsE2E.destroy());
    await expect(page.locator('.recent-forum-topics-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
