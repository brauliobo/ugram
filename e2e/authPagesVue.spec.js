import { expect, test } from './fixtures';
test('mounts the sign-in card from Vue without loading the legacy page tree', async ({ page, runtimeErrors }) => {
    await page.goto('./?test=1&authCard=signIn', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#auth-flow-root')).toBeAttached();
    await expect(page.locator('[data-testid="auth-sign-in"]')).toBeVisible();
    await expect(page.locator('[data-testid="auth-phone-input"]')).toBeAttached();
    const resources = await page.evaluate(() => performance.getEntriesByType('resource')
        .map((entry) => entry.name));
    expect(resources.some((url) => /src\/pages\/(cards|AuthCard|AuthCardsHost)/.test(url))).toBe(false);
    expect(runtimeErrors).toEqual([]);
});
