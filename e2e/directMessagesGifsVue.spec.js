import { expect, test } from './fixtures';
test('mounts migrated direct messages and GIF tabs with deterministic manager behavior', async ({ page, runtimeErrors }) => {
    await page.goto('/?vueSmoke=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (modulePath) => {
        const { mountDirectMessagesGifsE2E } = await import(modulePath);
        mountDirectMessagesGifsE2E();
    }, '/src/components/sidebarRight/tabs/directMessagesGifsE2eHarness.js');
    await expect(page.getByTestId('direct-messages-tab')).toBeVisible();
    await expect(page.getByTestId('direct-messages-price-section')).toBeVisible();
    await expect(page.getByTestId('direct-messages-stars-value')).toContainText('25');
    await page.locator('[data-testid="direct-messages-stars-input"]').evaluate((input) => {
        input.value = '25';
        input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(page.getByTestId('direct-messages-save')).toBeVisible();
    await page.getByTestId('direct-messages-save').click();
    await expect.poll(() => page.evaluate(() => window.__directMessagesGifsVueE2E.directSaveCalls)).toEqual([
        { chatId: 100, stars: 55, enabled: true }
    ]);
    await expect(page.getByTestId('gifs-tab')).toBeAttached();
    await expect(page.getByTestId('gifs-results').locator('.gif')).toHaveCount(1);
    await expect(page.getByTestId('gifs-search')).toBeVisible();
    await page.evaluate(() => window.__directMessagesGifsVueE2E.focusGifSearch());
    await expect(page.getByTestId('gifs-search')).toBeFocused();
    await expect(page.getByTestId('gifs-search')).toHaveAttribute('aria-label');
    await expect.poll(() => page.evaluate(() => window.__directMessagesGifsVueE2E.sidebarOpenCalls)).toBe(1);
    await page.evaluate(() => window.__directMessagesGifsVueE2E.loadNextGifPage());
    await expect(page.getByTestId('gifs-results').locator('.gif')).toHaveCount(2);
    await page.getByTestId('gifs-results').locator('.gif').first().dispatchEvent('click');
    await expect.poll(() => page.evaluate(() => window.__directMessagesGifsVueE2E.sentDocumentIds)).toEqual(['501']);
    await expect.poll(() => page.evaluate(() => window.__directMessagesGifsVueE2E.sidebarCloseCalls)).toBe(1);
    await page.evaluate(() => window.__directMessagesGifsVueE2E.destroy());
    await expect(page.locator('.direct-messages-e2e-host, .gifs-e2e-host')).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
});
