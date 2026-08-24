import { expect, test } from './fixtures';
async function installAuthMocks(page, mode) {
    await page.addInitScript((authMode) => {
        const install = () => {
            const rootScope = window.rootScope;
            if (!(rootScope === null || rootScope === void 0 ? void 0 : rootScope.managers)) {
                window.setTimeout(install, 0);
                return;
            }
            const managers = rootScope.managers;
            managers.appStateManager = { pushToState: async () => undefined };
            managers.timeManager = { getServerTimeOffset: async () => 0 };
            managers.passwordManager = {
                getState: async () => ({ hint: '' }),
                confirmPasswordResetEmail: async () => undefined
            };
            managers.appAccountManager = {
                prepareSignIn: async () => ({ country: 'US', this_dc: 2, nearest_dc: 2 }),
                getSuggestedLanguageCode: async () => undefined,
                getPasskeyLoginOptions: async () => {
                    throw new Error('passkeys disabled for e2e');
                },
                signIn: async () => ({ _: 'auth.authorizationSignUpRequired' }),
                exportLoginToken: async () => ({
                    _: 'auth.loginToken',
                    token: new Uint8Array([1, 3, 3, 7, 9, 11, 13, 17]),
                    expires: Date.now() / 1000 + 60
                }),
                importLoginToken: async () => ({
                    _: 'auth.loginToken',
                    token: new Uint8Array([1, 3, 3, 7, 9, 11, 13, 17]),
                    expires: Date.now() / 1000 + 60
                }),
                importWebTokenAuthorization: async () => new Promise((_, reject) => {
                    window.setTimeout(() => reject({ type: 'SESSION_PASSWORD_NEEDED' }), authMode === 'import' ? 1000 : 100);
                })
            };
            window.__authE2EMocksReady = authMode;
        };
        install();
    }, mode);
}
async function waitForAuthMocks(page, mode) {
    await page.waitForFunction((authMode) => window.__authE2EMocksReady === authMode, mode);
}
test('renders and validates the Vue sign-up card without credentials', async ({ page, runtimeErrors }) => {
    await page.goto('./?test=1&authCard=signUp', { waitUntil: 'domcontentloaded' });
    const card = page.locator('[data-testid="auth-sign-up-card"]');
    await expect(card).toBeVisible();
    const firstName = page.locator('[data-testid="auth-sign-up-first-name"]');
    const lastName = page.locator('[data-testid="auth-sign-up-last-name"]');
    await expect(firstName).toBeAttached();
    await expect(lastName).toBeAttached();
    await page.locator('[data-testid="auth-sign-up-submit"]').click();
    await expect(firstName).toHaveClass(/error/);
    await firstName.fill('Ada');
    await lastName.fill('Lovelace');
    await expect(page.locator('[data-testid="auth-sign-up-title"]')).toHaveText('Ada Lovelace');
    expect(runtimeErrors).toEqual([]);
});
test('transitions from the Vue code card to sign-up without credentials', async ({ page, runtimeErrors }) => {
    await installAuthMocks(page, 'signup');
    await page.goto('./?test=1&authCard=authCode', { waitUntil: 'domcontentloaded' });
    await waitForAuthMocks(page, 'signup');
    await expect(page.locator('[data-testid="auth-code-card"]')).toBeVisible();
    await page.locator('[data-testid="auth-code-input"]').fill('123456', { force: true });
    await expect(page.locator('[data-testid="auth-sign-up-card"]')).toBeVisible();
    expect(runtimeErrors).toEqual([]);
});
test('cancels Vue email recovery back to the Vue password card', async ({ page, runtimeErrors }) => {
    await page.goto('./?test=1&authCard=emailRecover', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-testid="auth-email-recover-card"]')).toBeVisible();
    await expect(page.locator('[data-testid="auth-email-recover-code-input"]')).toBeAttached();
    await page.locator('[data-testid="auth-email-recover-cancel"]').click();
    await expect(page.locator('[data-testid="auth-password-card"]')).toBeVisible();
    expect(runtimeErrors).toEqual([]);
});
test('renders, paints, and cancels Vue QR login without credentials', async ({ page, runtimeErrors }) => {
    await installAuthMocks(page, 'qr');
    await page.goto('./?test=1&authCard=signIn', { waitUntil: 'domcontentloaded' });
    await waitForAuthMocks(page, 'qr');
    await expect(page.locator('[data-testid="auth-sign-in"]')).toBeVisible();
    await page.locator('[data-testid="auth-qr-button"]').click();
    await expect(page.locator('[data-testid="auth-sign-qr-card"]')).toBeVisible();
    await expect(page.locator('canvas[class*=qrCanvas]')).toBeAttached();
    await page.locator('[data-testid="auth-qr-cancel"]').click();
    await expect(page.locator('[data-testid="auth-sign-in"]')).toBeVisible();
    expect(runtimeErrors).toEqual([]);
});
test('routes web-token import to Vue password recovery without credentials', async ({ page, runtimeErrors }) => {
    await installAuthMocks(page, 'import');
    await page.goto('./?test=1&authCard=signImport', { waitUntil: 'domcontentloaded' });
    await waitForAuthMocks(page, 'import');
    await expect(page.locator('[data-testid="auth-sign-import-card"]')).toBeVisible();
    await expect(page.locator('[data-testid="auth-password-card"]')).toBeVisible();
    expect(runtimeErrors).toEqual([]);
});
