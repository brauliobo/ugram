import {expect, test} from './fixtures';

test('renders rich text and cleans hot-reload guard scopes in Chromium', async({page, runtimeErrors}) => {
    await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
    await page.evaluate(async(modulePath) => {
        const {mountRichTextHotReloadE2E} = await import(modulePath);
        mountRichTextHotReloadE2E();
    }, '/src/lib/solidjs/richTextHotReloadE2eHarness.js');

    const host = page.getByTestId('rich-text-hot-reload-e2e');
    await expect(host).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__richTextHotReloadE2E.getState())).toEqual({
        text: 'Hello ',
        adapterText: 'Hello ',
        emojiCount: 1,
        adapterEmojiCount: 1,
        guard: {observed: 'outer', nested: 'inner', cleaned: true}
    });
    await page.evaluate(() => window.__richTextHotReloadE2E.render('Updated 🚀'));
    await expect.poll(() => page.evaluate(() => window.__richTextHotReloadE2E.getState().text)).toBe('Updated ');
    await page.evaluate(() => window.__richTextHotReloadE2E.destroy());
    await expect(host).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
