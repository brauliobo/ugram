import {expect, initializeE2ELocale, test} from './fixtures';
test('migrates requested-member loading, navigation, actions, finish, and cleanup without secrets', async({page, runtimeErrors}) => {
    await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
    await initializeE2ELocale(page);
    await page.evaluate(async(modulePath) => {
        const {mountChatRequestsE2E} = await import(modulePath);
        mountChatRequestsE2E();
    }, '/src/vue/settings/chatRequestsE2eHarness.js');
    await expect(page.getByTestId('chat-requests-tab')).toBeVisible();
    await expect(page.getByTestId('chat-request-row-101')).toContainText('Ada Lovelace');
    await expect(page.getByTestId('chat-request-row-102')).toContainText('Grace Hopper');
    await page.getByTestId('chat-request-row-101').click();
    await page.getByTestId('chat-request-add-101').click();
    await page.getByTestId('chat-request-dismiss-102').click();
    await expect.poll(() => page.evaluate(() => window.__chatRequestsVueE2E.openedPeerIds)).toEqual([101]);
    await expect.poll(() => page.evaluate(() => window.__chatRequestsVueE2E.approved)).toEqual([101]);
    await expect.poll(() => page.evaluate(() => window.__chatRequestsVueE2E.dismissed)).toEqual([102]);
    await page.getByTestId('chat-requests-search').fill('Grace');
    await expect(page.getByTestId('chat-request-row-102')).toContainText('Grace Hopper');
    await expect.poll(() => page.evaluate(() => window.__chatRequestsVueE2E.loadQueries)).toContain('Grace');
    await page.evaluate(() => window.__chatRequestsVueE2E.dispatchClose());
    await expect.poll(() => page.evaluate(() => window.__chatRequestsVueE2E.finishChanges)).toEqual([2]);
    await page.evaluate(() => window.__chatRequestsVueE2E.destroy());
    await expect(page.locator('.chat-requests-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
