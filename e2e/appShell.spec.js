import { test, expect } from './fixtures';
const EXPECTED_TITLE = 'Ugram';
const EXPECTED_DESCRIPTION = 'A Telegram Web K fork with local privacy, history, filters, and desktop/PWA polish.';
const EXPECTED_UX_ROOT = {
    preset: 'swift',
    presetClassName: 'is-ugram-ux-swift'
};
const REPORTED_RUNTIME_ERRORS = [
    /caches is not defined/i,
    /document is not defined/i,
    /mtproto worker error/i,
    /ErrorEven/i
];
function matchesReportedRuntimeError(error) {
    return REPORTED_RUNTIME_ERRORS.some((pattern) => pattern.test(error.message));
}
test('loads app shell metadata before auth-gated UI', async ({ page, runtimeErrors }) => {
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle(EXPECTED_TITLE);
    const metadata = await page.evaluate(() => {
        var _a;
        const meta = (selector) => { var _a; return (_a = document.querySelector(selector)) === null || _a === void 0 ? void 0 : _a.content; };
        return {
            applicationName: meta('meta[name="application-name"]'),
            description: meta('meta[name="description"]'),
            manifest: (_a = document.querySelector('link#manifest')) === null || _a === void 0 ? void 0 : _a.href,
            ogTitle: meta('meta[property="og:title"]')
        };
    });
    expect(metadata).toEqual({
        applicationName: EXPECTED_TITLE,
        description: EXPECTED_DESCRIPTION,
        manifest: expect.stringMatching(/site(?:_apple)?\.webmanifest\?v=/),
        ogTitle: EXPECTED_TITLE
    });
    const uxRoot = await page.evaluate((presetClassName) => {
        const root = document.documentElement;
        return {
            preset: root.dataset.ugramUxPreset,
            density: root.dataset.ugramUxDensity,
            motion: root.dataset.ugramUxMotion,
            hasPresetClass: root.classList.contains(presetClassName)
        };
    }, EXPECTED_UX_ROOT.presetClassName);
    expect(uxRoot).toEqual({
        preset: EXPECTED_UX_ROOT.preset,
        density: expect.any(String),
        motion: expect.any(String),
        hasPresetClass: true
    });
    expect(uxRoot.density).not.toBe('');
    expect(uxRoot.motion).not.toBe('');
    await expect(page.locator('#page-chats')).toBeAttached();
    await page.waitForTimeout(1000);
    expect(runtimeErrors.filter(matchesReportedRuntimeError)).toEqual([]);
    // Authenticated chats require a real MTProto session, so the Pages smoke test stops at the shell.
});
test('publishes the connected macOS shell token contract before auth', async ({ page, runtimeErrors }) => {
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    const tokens = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        return {
            titlebarHeight: style.getPropertyValue('--ugram-ux-shell-titlebar-height').trim(),
            toolbarHeight: style.getPropertyValue('--ugram-ux-shell-toolbar-height').trim(),
            shellFont: style.getPropertyValue('--ugram-ux-shell-font-family').trim()
        };
    });
    expect(tokens).toEqual({
        titlebarHeight: '50px',
        toolbarHeight: '50px',
        shellFont: expect.stringContaining('-apple-system')
    });
    expect(runtimeErrors.filter(matchesReportedRuntimeError)).toEqual([]);
});
