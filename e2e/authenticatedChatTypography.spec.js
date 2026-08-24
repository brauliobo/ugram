import { expect, test } from './authenticatedFixtures';
test('keeps desktop forwarded messages readable with nested media and long filenames', async ({ authenticatedPage: page, runtimeErrors }) => {
    await page.evaluate(async (modulePath) => {
        const { mountMessageTypographyE2E } = await import(modulePath);
        mountMessageTypographyE2E();
    }, '/src/components/chat/messageTypographyE2eHarness.js');
    const root = page.getByTestId('message-typography-e2e');
    await expect(root).toBeVisible();
    const metrics = await root.evaluate((element) => {
        const message = element.querySelector('[data-testid="forwarded-message-text"]');
        const documentName = element.querySelector('[data-testid="forwarded-document-name"]');
        const bubble = element.querySelector('[data-testid="forwarded-message-bubble"]');
        return {
            bubbleWidth: bubble === null || bubble === void 0 ? void 0 : bubble.getBoundingClientRect().width,
            messageFontSize: message && getComputedStyle(message).fontSize,
            documentFontSize: documentName && getComputedStyle(documentName).fontSize,
            documentOverflow: documentName && getComputedStyle(documentName).textOverflow,
            documentWhiteSpace: documentName && getComputedStyle(documentName).whiteSpace,
            forwardedFontSize: getComputedStyle(element.querySelector('.bubble-name-forwarded')).fontSize,
            forwardedLineHeight: getComputedStyle(element.querySelector('.bubble-name-forwarded')).lineHeight
        };
    });
    expect(metrics.bubbleWidth).toBeGreaterThan(480);
    expect(Number.parseFloat(metrics.messageFontSize || '0')).toBeGreaterThanOrEqual(17);
    expect(Number.parseFloat(metrics.documentFontSize || '0')).toBeGreaterThanOrEqual(17);
    expect(metrics.documentOverflow).toBe('ellipsis');
    expect(metrics.documentWhiteSpace).toBe('nowrap');
    expect(Number.parseFloat(metrics.forwardedFontSize || '0')).toBeLessThan(Number.parseFloat(metrics.messageFontSize || '0'));
    expect(metrics.forwardedLineHeight).toBeTruthy();
    await page.evaluate(() => window.__messageTypographyE2E.destroy());
    expect(runtimeErrors).toEqual([]);
});
