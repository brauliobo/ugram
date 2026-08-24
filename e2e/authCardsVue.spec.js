import { expect, test } from './fixtures';
test('navigates from the Vue code card back to the Vue sign-in card without runtime errors', async ({ page, runtimeErrors }) => {
    await page.goto('./?test=1&authCard=authCode', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-testid="auth-code-card"]')).toBeVisible();
    await expect(page.locator('[data-testid="auth-code-input"]')).toBeAttached();
    await expect(page.locator('[data-testid="auth-edit-phone"]')).toBeVisible();
    await page.locator('[data-testid="auth-edit-phone"]').click();
    await expect(page.locator('[data-testid="auth-sign-in"]')).toBeVisible();
    await expect(page.locator('[data-testid="auth-phone-input"]')).toBeAttached();
    expect(runtimeErrors).toEqual([]);
});
test('renders the Vue password card with its recovery controls without secrets', async ({ page, runtimeErrors }) => {
    await page.goto('./?test=1&authCard=password', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-testid="auth-password-card"]')).toBeVisible();
    await expect(page.locator('[data-testid="auth-password-input"]')).toBeAttached();
    await expect(page.locator('[data-testid="auth-password-submit"]')).toBeVisible();
    await expect(page.locator('[data-testid="auth-forgot-password"]')).toBeVisible();
    expect(runtimeErrors).toEqual([]);
});
