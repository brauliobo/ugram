import { expect, test } from './authenticatedFixtures';
test('keeps the macOS shell panes and conversation chrome connected', async ({ authenticatedPage: page, runtimeErrors }) => {
    var _a, _b, _c;
    await expect(page.locator('#page-chats')).toBeVisible();
    const topbar = page.locator('#column-center .topbar:visible').first();
    if (!(await topbar.count())) {
        test.skip(true, 'The authorized account did not open a chat with a visible conversation toolbar');
    }
    const shell = await page.evaluate(() => {
        var _a, _b, _c, _d, _e, _f, _g;
        const root = document.documentElement;
        const topbar = document.querySelector('#column-center .topbar:not(.hide)');
        const composer = document.querySelector('#column-center .chat-input-main');
        const folders = document.querySelector('#folders-sidebar');
        const style = (element) => element ? getComputedStyle(element) : undefined;
        return {
            preset: root.dataset.ugramUxPreset,
            detailChromeWidth: getComputedStyle(root).getPropertyValue('--detail-chrome-width').trim(),
            messageReadingWidth: getComputedStyle(root).getPropertyValue('--message-reading-width').trim(),
            topbar: topbar && {
                borderRadius: (_a = style(topbar)) === null || _a === void 0 ? void 0 : _a.borderRadius,
                boxShadow: (_b = style(topbar)) === null || _b === void 0 ? void 0 : _b.boxShadow,
                width: (_c = style(topbar)) === null || _c === void 0 ? void 0 : _c.width
            },
            composer: composer && {
                borderRadius: (_d = style(composer)) === null || _d === void 0 ? void 0 : _d.borderRadius,
                width: (_e = style(composer)) === null || _e === void 0 ? void 0 : _e.width
            },
            folders: folders && {
                borderRadius: (_f = style(folders)) === null || _f === void 0 ? void 0 : _f.borderRadius,
                backgroundImage: (_g = style(folders)) === null || _g === void 0 ? void 0 : _g.backgroundImage
            }
        };
    });
    expect(shell.preset).toBe('swift');
    expect(shell.detailChromeWidth).toMatch(/px$/);
    expect(shell.messageReadingWidth).toMatch(/px$/);
    expect(Number.parseFloat((_a = shell.topbar) === null || _a === void 0 ? void 0 : _a.borderRadius)).toBe(16);
    expect((_b = shell.topbar) === null || _b === void 0 ? void 0 : _b.boxShadow).not.toBe('none');
    expect(Number.parseFloat((_c = shell.composer) === null || _c === void 0 ? void 0 : _c.width)).toBeCloseTo(Number.parseFloat(shell.detailChromeWidth) - 16, 0);
    if (shell.folders) {
        expect(Number.parseFloat(shell.folders.borderRadius)).toBe(16);
        expect(shell.folders.backgroundImage).toBe('none');
    }
    expect(runtimeErrors).toEqual([]);
});
