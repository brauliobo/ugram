import {expect, test} from './fixtures';
test('chat automation manages a connected bot without secrets', async({page, runtimeErrors}) => {
    await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
    await page.evaluate(async(modulePath) => {
        const {mountChatAutomationE2E} = await import(modulePath);
        mountChatAutomationE2E();
    }, '/src/vue/settings/chatAutomationE2eHarness.js');
    await expect(page.getByTestId('chat-automation-tab')).toBeVisible();
    await expect(page.getByTestId('chat-automation-bot-dialog')).toBeVisible();
    await page.getByTestId('chat-automation-bot-row').press('Enter');
    await expect.poll(() => page.evaluate(() => window.__chatAutomationVueE2E.openedPeers)).toEqual([42]);
    await expect(page.getByTestId('chat-automation-permissions')).toBeVisible();
    await page.getByTestId('chat-automation-remove-bot').click();
    await expect(page.getByTestId('chat-automation-bot-input')).toBeVisible();
    await page.getByTestId('chat-automation-bot-input').fill('candidate_bot');
    await expect.poll(() => page.evaluate(() => window.__chatAutomationVueE2E.searchCalls)).toEqual(['candidate_bot']);
    await page.getByTestId('chat-automation-add-bot').click();
    await expect(page.getByTestId('chat-automation-bot-dialog')).toBeVisible();
    await expect(page.getByTestId('chat-automation-permissions')).toBeVisible();
    await page.getByTestId('chat-automation-access').locator('label').nth(1).click();
    await page.getByTestId('chat-automation-included-chats').click();
    await expect.poll(() => page.evaluate(() => window.__chatAutomationVueE2E.pickerCalls.length)).toBe(1);
    await page.evaluate(() => window.__chatAutomationVueE2E.selectRecipients([101], ['contacts']));
    await expect(page.getByTestId('chat-automation-included-chats')).toContainText('1 user');
    await page.getByTestId('chat-automation-excluded-chats').click();
    await expect.poll(() => page.evaluate(() => window.__chatAutomationVueE2E.pickerCalls.length)).toBe(2);
    await expect.poll(() => page.evaluate(() => window.__chatAutomationVueE2E.pickerCalls[1].excludeUsersOnly)).toBe(true);
    await page.evaluate(() => window.__chatAutomationVueE2E.selectRecipients([202], []));
    await expect(page.getByTestId('chat-automation-excluded-chats')).toContainText('1 user');
    await page.getByTestId('chat-automation-permission-group-messages').click();
    await page.getByTestId('chat-automation-permission-edit_username').click();
    await expect.poll(() => page.evaluate(() => window.__chatAutomationVueE2E.permissionWarnings)).toEqual(['ChatAutomation.UsernameWarning']);
    const cancelled = await page.evaluate(() => window.__chatAutomationVueE2E.requestClose());
    expect(cancelled).toBe(false);
    await expect.poll(() => page.evaluate(() => window.__chatAutomationVueE2E.cancelCalls)).toBe(1);
    await page.getByTestId('chat-automation-save').click();
    await expect.poll(() => page.evaluate(() => window.__chatAutomationVueE2E.managerCalls.length)).toBe(1);
    await expect.poll(() => page.evaluate(() => window.__chatAutomationVueE2E.closed)).toBe(true);
    await expect.poll(() => page.evaluate(() => window.__chatAutomationVueE2E.managerCalls[0].recipients.users)).toEqual([101]);
    await expect.poll(() => page.evaluate(() => window.__chatAutomationVueE2E.managerCalls[0].recipients.exclude_users)).toEqual([202]);
    await page.evaluate(() => window.__chatAutomationVueE2E.destroy());
    await expect(page.locator('.chat-automation-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});

test('handles connection reviews and chat plate actions through Vue', async({page, runtimeErrors}) => {
    await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
    await page.evaluate(async(modulePath) => {
        const harness = await import(modulePath);
        harness.mountChatAutomationReviewE2E();
        harness.mountChatAutomationPlateE2E();
    }, '/src/vue/settings/chatAutomationE2eHarness.js');

    await page.getByTestId('chat-automation-review-expand').click();
    await expect(page.getByTestId('chat-automation-connection-review')).toBeVisible();
    await page.getByTestId('chat-automation-review-confirm').click();
    await expect.poll(() => page.evaluate(() => window.__chatAutomationReviewVueE2E.confirmed)).toEqual([42]);
    await page.getByTestId('chat-automation-review-reject').click();
    await expect.poll(() => page.evaluate(() => window.__chatAutomationReviewVueE2E.rejected)).toEqual([77]);
    await expect(page.getByTestId('chat-automation-connection-review')).toHaveCount(0);

    await expect(page.getByTestId('chat-automation-plate')).toBeVisible();
    await page.getByTestId('chat-automation-toggle').click();
    await expect.poll(() => page.evaluate(() => window.__chatAutomationPlateVueE2E.toggleCalls.length)).toBe(1);
    await page.getByTestId('chat-automation-menu-button').click();
    await page.getByTestId('chat-automation-manage').click();
    await expect.poll(() => page.evaluate(() => window.__chatAutomationPlateVueE2E.openedUrls)).toEqual(['https://t.me/automation']);
    await page.getByTestId('chat-automation-menu-button').click();
    await page.getByTestId('chat-automation-remove-from-chat').click();
    await expect.poll(() => page.evaluate(() => window.__chatAutomationPlateVueE2E.removeCalls.length)).toBe(1);

    await page.evaluate(() => {
        window.__chatAutomationReviewVueE2E.destroy();
        window.__chatAutomationPlateVueE2E.destroy();
    });
    expect(runtimeErrors).toEqual([]);
});

for(const viewport of [
    {name: 'phone', width: 390, height: 844},
    {name: 'tablet', width: 820, height: 1180}
]) {
    test(`keeps Chat Automation actions usable on ${viewport.name}`, async({page, runtimeErrors}) => {
        await page.setViewportSize({width: viewport.width, height: viewport.height});
        await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
        await page.evaluate(async(modulePath) => {
            const {mountChatAutomationE2E} = await import(modulePath);
            mountChatAutomationE2E();
        }, '/src/vue/settings/chatAutomationE2eHarness.js');
        const tab = page.getByTestId('chat-automation-tab');
        await expect(tab).toBeVisible();
        const bounds = await tab.boundingBox();
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
        await page.getByTestId('chat-automation-remove-bot').click();
        await expect(page.getByTestId('chat-automation-bot-input')).toBeVisible();
        await page.evaluate(() => window.__chatAutomationVueE2E.destroy());
        expect(runtimeErrors).toEqual([]);
    });
}
