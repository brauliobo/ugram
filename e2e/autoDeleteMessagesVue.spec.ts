import {expect, test} from './fixtures';

test('migrates auto-delete settings and custom duration behavior without secrets', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountAutoDeleteMessagesE2E} = await import(modulePath);
    mountAutoDeleteMessagesE2E();
  }, '/src/vue/settings/autoDeleteMessagesE2eHarness.ts');

  await expect(page.getByTestId('auto-delete-messages-settings')).toBeVisible();
  await expect(page.getByTestId('auto-delete-option')).toHaveCount(4);
  await expect(page.locator('[data-testid="auto-delete-option"][aria-checked="true"]')).toHaveAttribute('data-value', '0');
  await expect(page.getByTestId('auto-delete-messages-save')).toBeHidden();

  await page.locator('[data-testid="auto-delete-option"][data-value="604800"]').click();
  await expect(page.locator('[data-testid="auto-delete-option"][aria-checked="true"]')).toHaveAttribute('data-value', '604800');
  await expect(page.getByTestId('auto-delete-messages-save')).toBeVisible();

  await page.getByTestId('auto-delete-custom-option').click();
  const popup = page.locator('.popup.auto-delete-messages-custom-time-popup');
  await expect(popup.getByTestId('auto-delete-custom-time-content')).toBeVisible();
  await expect(popup.getByTestId('auto-delete-duration-option')).toHaveCount(17);

  await popup.locator('[data-testid="auto-delete-duration-option"][data-value="172800"]').click();
  await popup.locator('.popup-buttons .popup-button').first().click();
  await expect(popup).toHaveCount(0);
  await expect(page.locator('[data-testid="auto-delete-option"][aria-checked="true"]')).toHaveAttribute('data-value', '172800');

  await page.getByTestId('auto-delete-messages-save').click();
  await expect.poll(() => page.evaluate(() => (window as any).__autoDeleteMessagesVueE2E.savedPeriods)).toEqual([172800]);
  await expect.poll(() => page.evaluate(() => (window as any).__autoDeleteMessagesVueE2E.onSavedPeriods)).toEqual([172800]);
  await expect.poll(() => page.evaluate(() => (window as any).__autoDeleteMessagesVueE2E.closeCalls)).toBe(1);

  await page.evaluate(() => (window as any).__autoDeleteMessagesVueE2E.destroy());
  await expect(page.locator('.auto-delete-messages-e2e-host, .auto-delete-messages-e2e-header')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
