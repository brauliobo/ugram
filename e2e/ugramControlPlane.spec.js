import { test, expect } from './fixtures';
test('applies streamer and density through the Ugram e2e helpers', async ({ page }) => {
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__ugramE2E);
    const result = await page.evaluate(() => {
        const api = window.__ugramE2E;
        api.applyUgramUx({
            appearance: { streamerMode: true },
            ux: { preset: 'tdesktop', density: 'compact', motion: 'reduced' }
        });
        const root = document.documentElement;
        return {
            streamer: root.classList.contains('ugram-ux-streamer'),
            preset: root.dataset.ugramUxPreset,
            density: root.dataset.ugramUxDensity,
            motion: root.dataset.ugramUxMotion,
            hide: api.matchesShadowHide([{ id: '1', pattern: 'secret', enabled: true }], 'top secret'),
            flags: api.getForwardFlags('hideSender'),
            expired: api.isRecordExpired(0, 1)
        };
    });
    expect(result).toEqual({
        streamer: true,
        preset: 'tdesktop',
        density: 'compact',
        motion: 'reduced',
        hide: true,
        flags: { dropAuthor: true, dropCaptions: false },
        expired: true
    });
});
