import {expect, test} from './fixtures';

test('keeps forwarded headers compact inside native-width media messages', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async() => {
    const {mountMessageTypographyE2E} = await import('/src/components/chat/messageTypographyE2eHarness.js');
    mountMessageTypographyE2E();
  });
  const root = page.getByTestId('message-typography-e2e');
  await expect(root).toBeVisible();
  const metrics = await root.evaluate((element) => {
    const message = element.querySelector('[data-testid="forwarded-message-text"]');
    const documentName = element.querySelector('[data-testid="forwarded-document-name"]');
    const wrapper = element.querySelector('[data-testid="forwarded-message-wrapper"]');
    const forwarded = element.querySelector('.bubble-name-forwarded');
    const forwardedStyles = getComputedStyle(forwarded);
    return {
      bubbleWidth: wrapper.getBoundingClientRect().width,
      documentFontSize: getComputedStyle(documentName).fontSize,
      documentOverflow: getComputedStyle(documentName).textOverflow,
      documentWhiteSpace: getComputedStyle(documentName).whiteSpace,
      forwardedFontSize: forwardedStyles.fontSize,
      forwardedHeight: forwarded.getBoundingClientRect().height,
      forwardedLineHeight: Number.parseFloat(forwardedStyles.lineHeight),
      forwardedOverflow: forwarded.scrollWidth > forwarded.clientWidth,
      messageFontSize: getComputedStyle(message).fontSize
    };
  });
  expect(metrics.bubbleWidth).toBeLessThanOrEqual(431);
  expect(metrics.bubbleWidth).toBeGreaterThanOrEqual(320);
  expect(Number.parseFloat(metrics.messageFontSize)).toBeGreaterThan(Number.parseFloat(metrics.forwardedFontSize));
  expect(Number.parseFloat(metrics.documentFontSize)).toBeGreaterThanOrEqual(Number.parseFloat(metrics.forwardedFontSize));
  expect(metrics.documentOverflow).toBe('ellipsis');
  expect(metrics.documentWhiteSpace).toBe('nowrap');
  expect(metrics.forwardedHeight).toBeLessThanOrEqual(metrics.forwardedLineHeight * 2 + 1);
  expect(metrics.forwardedOverflow).toBe(false);
  await page.evaluate(() => window.__messageTypographyE2E.destroy());
  await expect(root).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
