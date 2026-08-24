import { expect, test } from './fixtures';
test('migrates included and excluded chat selection without secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountIncludedChatsE2E } = await import(modulePath);
        mountIncludedChatsE2E('included');
    }, '/src/vue/settings/includedChatsE2eHarness.js');
    await expect(page.getByTestId('included-chats-tab')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('included-peer-101')).toContainText('Included Alice');
    await expect(page.getByTestId('included-peer--202')).toContainText('Included Work group');
    await page.getByTestId('included-category-groups').click();
    await page.getByTestId('included-peer--202').locator('input').evaluate((input) => {
        input.checked = true;
        input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.getByTestId('included-chats-confirm').click();
    await expect.poll(() => page.evaluate(() => {
        var _a, _b;
        const state = window.__includedChatsVueE2E;
        return {
            mode: state.mode,
            closed: state.closed,
            includePeerIds: (_a = state.saved) === null || _a === void 0 ? void 0 : _a.includePeerIds,
            pFlags: (_b = state.saved) === null || _b === void 0 ? void 0 : _b.pFlags
        };
    })).toEqual({
        mode: 'included',
        closed: 1,
        includePeerIds: [101, -202],
        pFlags: { contacts: true, groups: true }
    });
    await page.evaluate(() => window.__includedChatsVueE2E.destroy());
    await expect(page.locator('.included-chats-e2e-host')).toHaveCount(0);
    await page.evaluate(async (modulePath) => {
        const { mountIncludedChatsE2E } = await import(modulePath);
        mountIncludedChatsE2E('excluded');
    }, '/src/vue/settings/includedChatsE2eHarness.js');
    await expect(page.getByTestId('included-chats-tab')).toHaveAttribute('data-mode', 'excluded');
    await expect(page.getByTestId('included-chats-confirm')).toBeVisible();
    await page.getByTestId('included-category-exclude_read').click();
    await page.getByTestId('included-peer-101').locator('input').evaluate((input) => {
        input.checked = true;
        input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.getByTestId('included-chats-confirm').click();
    await expect.poll(() => page.evaluate(() => {
        var _a, _b;
        const state = window.__includedChatsVueE2E;
        return {
            mode: state.mode,
            closed: state.closed,
            excludePeerIds: (_a = state.saved) === null || _a === void 0 ? void 0 : _a.excludePeerIds,
            pFlags: (_b = state.saved) === null || _b === void 0 ? void 0 : _b.pFlags
        };
    })).toEqual({
        mode: 'excluded',
        closed: 1,
        excludePeerIds: [-202, 101],
        pFlags: { exclude_muted: true, exclude_read: true }
    });
    const cleanup = await page.evaluate(() => {
        const state = window.__includedChatsVueE2E;
        state.destroy();
        return { selectorDestroyed: state.selectorDestroyed };
    });
    expect(cleanup).toEqual({ selectorDestroyed: 1 });
    await expect(page.locator('.included-chats-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
