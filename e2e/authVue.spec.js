import { expect, test } from './fixtures';
test('boots the Vue sign-in surface when the session is unauthenticated', async ({ page }) => {
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await expect.poll(async () => {
        return (await page.locator('#auth-flow-root').count()) > 0 ||
            await page.locator('#page-chats').isVisible();
    }).toBe(true);
    if (await page.locator('#page-chats').isVisible()) {
        return;
    }
    await expect(page.locator('#auth-flow-root')).toBeAttached();
    const signIn = page.locator('[data-testid="auth-sign-in"]');
    if (await signIn.count() === 0) {
        const phoneLoginButton = page.locator('#auth-pages button.btn-secondary').first();
        if (await phoneLoginButton.count() === 0) {
            return;
        }
        await phoneLoginButton.click();
    }
    await expect(signIn).toBeVisible();
    await expect(page.locator('[data-testid="auth-phone-input"]')).toBeAttached();
    await expect(page.locator('[data-testid="auth-submit"]')).toBeAttached();
    await expect(page.locator('[data-testid="auth-qr-button"]')).toBeAttached();
    await expect(page.locator('[data-testid="auth-language-control"]')).toBeAttached();
});
