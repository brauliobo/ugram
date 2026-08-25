import {expect, test} from '@playwright/test';

async function mount(page, options) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async({modulePath, options}) => {
    const {mountSuggestPostPopupE2E} = await import(modulePath);
    mountSuggestPostPopupE2E(options);
  }, {modulePath: '/src/components/chat/suggestPostPopup/e2eHarness.js', options});
}

test('validates, clamps, focuses, schedules, clears, and submits the public payload', async({page}) => {
  await mount(page, {initialStars: 4});
  const stars = page.getByTestId('suggest-post-stars');
  await expect(stars).toBeFocused();
  await expect(stars).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByTestId('suggest-post-submit')).toBeDisabled();
  await stars.fill('999');
  await expect(stars).toHaveValue('100');
  await page.getByTestId('suggest-post-time').click();
  await expect.poll(() => page.evaluate(() => window.__suggestPostPopupE2E.calls)).toContain('date-picker');
  await expect(page.getByTestId('suggest-post-time')).toContainText('15:30');
  await page.locator('.suggest-post-clear-time').click();
  await expect(page.getByTestId('suggest-post-time')).not.toContainText('15:30');
  await page.getByTestId('suggest-post-submit').click();
  await expect.poll(() => page.evaluate(() => window.__suggestPostPopupE2E.calls)).toContainEqual({stars: 100});
});

test('keeps RTL and phone geometry deterministic', async({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await mount(page, {rtl: true});
  const content = page.getByTestId('suggest-post-content');
  await expect(content).toHaveAttribute('dir', 'rtl');
  const box = await content.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});
