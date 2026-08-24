import { expect, test } from './authenticatedFixtures';
test('renders a web-page thumbnail even when the photo auto-download policy is disabled', async ({ authenticatedPage: page, runtimeErrors }) => {
    await page.evaluate(async (modulePath) => {
        const { renderWebPagePreviewE2E } = await import(modulePath);
        await renderWebPagePreviewE2E();
    }, '/src/components/chat/webPagePreviewE2eHarness.js');
    const preview = page.getByTestId('web-page-preview-e2e');
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute('data-download-mode', 'full');
    await expect(preview.locator('img.media-photo')).toHaveAttribute('src', /^data:image\/gif;base64,/);
    await preview.evaluate((element) => element.remove());
    expect(runtimeErrors).toEqual([]);
});
