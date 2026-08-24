import { test, expect } from './fixtures';
test('exposes persist and regex helpers without a Telegram session', async ({ page }) => {
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__ugramE2E);
    const result = await page.evaluate(async () => {
        const api = window.__ugramE2E;
        const persist = await api.requestPersistentStorage();
        const bubble = document.createElement('div');
        bubble.className = 'bubble';
        document.body.append(bubble);
        bubble.classList.add('is-ugram-deleted');
        return {
            persistKeys: Object.keys(persist).sort(),
            safe: !!api.compileShadowHide('hello'),
            unsafe: api.compileShadowHide('(') == null,
            deleted: bubble.classList.contains('is-ugram-deleted')
        };
    });
    expect(result.persistKeys).toEqual(['newlyGranted', 'persisted']);
    expect(result.safe).toBe(true);
    expect(result.unsafe).toBe(true);
    expect(result.deleted).toBe(true);
});
