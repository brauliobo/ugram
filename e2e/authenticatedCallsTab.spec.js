import { expect, test } from './authenticatedFixtures';
test('opens the dedicated Calls tab from the desktop phone toolbar', async ({ authenticatedPage: page, runtimeErrors }) => {
    await expect(page.locator('#page-chats')).toBeVisible();
    const bottomBar = page.locator('.ugram-sidebar-bottom-bar');
    if (!(await bottomBar.isVisible())) {
        test.skip(true, 'The desktop bottom navigation is not visible at this viewport');
    }
    await bottomBar.getByRole('button', { name: 'Calls' }).click();
    await expect(page.getByTestId('calls-tab')).toBeVisible();
    await expect(page.getByTestId('create-new-call')).toBeVisible();
    await expect(page.getByTestId('create-new-call').locator('.tgico-phone')).toBeVisible();
    const rows = page.getByTestId('call-row');
    if (await rows.count()) {
        const firstRow = rows.first();
        await expect(firstRow.locator('.calls-row__status-icon')).toHaveClass(/tgico-(phone|videocamera)/);
        await expect(firstRow.locator('.calls-row__date')).not.toContainText('[object HTMLSpanElement]');
    }
    expect(runtimeErrors).toEqual([]);
});
