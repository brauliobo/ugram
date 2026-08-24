import { test, expect } from './fixtures';
function paintedQrPixelCount(page) {
    return page.evaluate(() => {
        const canvas = document.querySelector('canvas[class*=qrCanvas]');
        if (!canvas)
            return 0;
        const ctx = canvas.getContext('2d');
        if (!ctx)
            return 0;
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let painted = 0;
        for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3])
                ++painted;
        }
        return painted;
    });
}
test('renders login QR code canvas', async ({ page }) => {
    await page.goto('./?test=1&authCard=signIn', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
        const managers = window.rootScope.managers;
        managers.appAccountManager = {
            exportLoginToken: async () => ({
                _: 'auth.loginToken',
                token: new Uint8Array([1, 3, 3, 7, 9, 11, 13, 17]),
                expires: Date.now() / 1000 + 60
            }),
            importLoginToken: async () => ({
                _: 'auth.loginToken',
                token: new Uint8Array([1, 3, 3, 7, 9, 11, 13, 17]),
                expires: Date.now() / 1000 + 60
            })
        };
        managers.appStateManager = { pushToState: async () => undefined };
        managers.timeManager = { getServerTimeOffset: async () => 0 };
    });
    await page.locator('[data-testid="auth-qr-button"]').click();
    await expect(page.getByText('Scan with Telegram app on your phone')).toBeVisible();
    await expect.poll(() => paintedQrPixelCount(page)).toBeGreaterThan(0);
});
