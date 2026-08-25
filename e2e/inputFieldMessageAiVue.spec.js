import {expect, test} from '@playwright/test';

const url = '/?vueSmoke=1&inputFieldMessageAiSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

test.beforeEach(async({page}) => {
  await page.goto(url, {waitUntil: 'domcontentloaded'});
  await expect(page.getByTestId('input-field-message-shell')).toBeVisible();
});

test('tracks dynamic resize thresholds and forced visibility', async({page}) => {
  const button = page.getByTestId('input-field-message-ai-editor');

  await expect(button).toHaveCount(0);
  await page.evaluate(() => window.__inputFieldMessageAiSmoke.setHeight(100));
  await expect(button).toBeVisible();

  await page.evaluate(() => window.__inputFieldMessageAiSmoke.setThreshold(120));
  await expect(button).toHaveCount(0);
  await page.evaluate(() => window.__inputFieldMessageAiSmoke.setHeight(120));
  await expect(button).toBeVisible();

  await page.evaluate(() => window.__inputFieldMessageAiSmoke.setForceHidden(true));
  await expect(button).toHaveCount(0);
  await page.evaluate(() => window.__inputFieldMessageAiSmoke.setForceHidden(false));
  await expect(button).toBeVisible();
});

test('opens the public contract by keyboard and applies text with entities', async({page}) => {
  await page.evaluate(() => window.__inputFieldMessageAiSmoke.setHeight(100));
  const button = page.getByTestId('input-field-message-ai-editor');
  const status = page.getByTestId('input-field-message-ai-status');

  await expect(button).toHaveAccessibleName('AI Editor');
  await button.focus();
  await page.keyboard.press('Enter');

  await expect(status).toHaveAttribute('data-contract', 'true');
  await expect(status).toHaveText(JSON.stringify({
    text: 'Polished text',
    entities: [{_: 'messageEntityBold', offset: 0, length: 8}]
  }));
  await expect.poll(() => page.evaluate(() => window.__inputFieldMessageAiSmoke.getOpenCount())).toBe(1);
});

test('places the AI control at the logical end in LTR and RTL', async({page}) => {
  await page.evaluate(() => window.__inputFieldMessageAiSmoke.setHeight(100));
  const shell = page.getByTestId('input-field-message-shell');
  const button = page.getByTestId('input-field-message-ai-editor');
  const [ltrShell, ltrButton] = await Promise.all([shell.boundingBox(), button.boundingBox()]);

  expect(ltrButton.x).toBeGreaterThan(ltrShell.x + ltrShell.width / 2);
  await page.evaluate(() => window.__inputFieldMessageAiSmoke.setDirection('rtl'));
  const rtlButton = await button.boundingBox();
  expect(rtlButton.x + rtlButton.width).toBeLessThan(ltrShell.x + ltrShell.width / 2);
});
