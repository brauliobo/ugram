import { expect, test } from './fixtures';
test('migrates chat-member loading, controls, and cleanup without secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountChatMembersE2E } = await import(modulePath);
        mountChatMembersE2E();
    }, '/src/vue/settings/chatMembersE2eHarness.js');
    await expect(page.getByTestId('chat-members-tab')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByText('Participant Seven')).toBeVisible();
    await expect(page.getByTestId('chat-members-add')).toBeVisible();
    await expect(page.getByTestId('chat-members-hide-section')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__chatMembersVueE2E.participantLoads)).toBe(1);
    await page.getByTestId('chat-members-add').click();
    await page.getByTestId('chat-members-hide-members').evaluate((input) => {
        input.checked = true;
        input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect.poll(() => page.evaluate(() => window.__chatMembersVueE2E.openedAddPeerIds)).toEqual([42]);
    await expect.poll(() => page.evaluate(() => window.__chatMembersVueE2E.hiddenToggles)).toEqual([true]);
    await page.getByTestId('peer-selector-row-7').click();
    await expect.poll(() => page.evaluate(() => window.__chatMembersVueE2E.openedPeers)).toEqual([7]);
    await page.locator('.peer-selector-more').click();
    await page.locator('.peer-selector-action').last().click();
    await expect.poll(() => page.evaluate(() => window.__chatMembersVueE2E.removedPeers)).toEqual([7]);
    const cleanup = await page.evaluate(() => {
        const state = window.__chatMembersVueE2E;
        state.destroy();
        return {
            selectorDestroyed: state.selectorDestroyed
        };
    });
    expect(cleanup).toEqual({ selectorDestroyed: 1 });
    await expect(page.locator('.chat-members-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
