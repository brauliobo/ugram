import {expect, test} from './fixtures';

async function mount(page) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountLockButtonE2E} = await import(modulePath);
    mountLockButtonE2E();
  }, '/src/vue/sidebar/lockButtonE2eHarness.js');
}

test('locks from keyboard, validates passcode, and disposes native Vue state', async({page, runtimeErrors}) => {
  await mount(page);
  const button = page.getByTestId('sidebar-lock-button');
  await expect(button).toBeVisible();
  await expect(button).toHaveAttribute('aria-label', /lock/i);
  await button.focus();
  await page.keyboard.press('Enter');

  const screen = page.getByTestId('passcode-lock-screen');
  await expect(screen).toBeVisible();
  const input = page.getByTestId('passcode-lock-input');
  await page.keyboard.press('2');
  await expect(input).toBeFocused();
  await input.fill('wrong');
  await page.getByTestId('passcode-lock-submit').click();
  await expect(screen.getByRole('alert')).toBeVisible();

  await page.getByTestId('passcode-lock-visibility').click();
  await expect(input).toHaveAttribute('type', 'text');
  await input.fill('2468');
  await page.getByTestId('passcode-lock-submit').click();
  await expect(screen).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__lockButtonVueE2E.log)).toEqual(['lock', 'unlock']);

  await page.evaluate(() => window.__lockButtonVueE2E.publishEnabled(false));
  await expect(button).toBeHidden();
  await page.evaluate(() => window.__lockButtonVueE2E.publishEnabled(true));
  await expect(button).toBeVisible();
  await page.evaluate(() => window.__lockButtonVueE2E.destroy());
  await expect(button).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});

test.describe('responsive lock placement', () => {
  for(const viewport of [{width: 390, height: 844}, {width: 820, height: 1180}]) {
    test(`keeps the passcode card usable at ${viewport.width}x${viewport.height}`, async({page, runtimeErrors}) => {
      await page.setViewportSize(viewport);
      await mount(page);
      await page.getByTestId('sidebar-lock-button').click();
      const card = page.getByTestId('passcode-lock-screen').locator('[class*="Card"]');
      await expect(card).toBeVisible();
      const box = await card.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      await page.evaluate(() => window.__lockButtonVueE2E.destroy());
      expect(runtimeErrors).toEqual([]);
    });
  }
});
