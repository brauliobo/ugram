import { expect, test } from './fixtures';
test('renders the Calls tab shell and create-call entry', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountCallsTabE2E } = await import(modulePath);
        mountCallsTabE2E();
    }, '/src/components/sidebarLeft/tabs/callsE2eHarness.js');
    await expect(page.getByTestId('calls-tab')).toBeVisible();
    await expect(page.getByTestId('recent-calls-list')).toBeVisible();
    await expect(page.getByTestId('create-new-call')).toContainText('Create New Call');
    await expect(page.getByText('No recent calls')).toBeVisible();
    await page.evaluate(() => window.__callsTabVueE2E.destroy());
    await expect(page.locator('.calls-tab-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
