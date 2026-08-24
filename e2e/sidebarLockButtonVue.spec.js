import { expect, test } from './fixtures';
test('renders and disposes the Vue/Pug sidebar lock control without secrets', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountLockButtonE2E } = await import(modulePath);
        mountLockButtonE2E();
    }, '/src/vue/sidebar/lockButtonE2eHarness.js');
    const button = page.getByTestId('sidebar-lock-button');
    await expect(button).toBeVisible();
    await expect(button.locator('svg')).toBeVisible();
    await button.click();
    await expect(button).toHaveAttribute('data-lock-count', '1');
    await page.evaluate(() => window.__lockButtonVueE2E.destroy());
    await expect(button).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
