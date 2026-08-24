import {expect, test} from './authenticatedFixtures';

test('renders the tdesktop-style forward/share surface with its connected regions', async({authenticatedPage: page, runtimeErrors}) => {
  await page.evaluate(async(modulePath) => {
    const {showForwardShareModalE2E} = await import(modulePath);
    showForwardShareModalE2E();
  }, '/src/components/popups/forwardE2eHarness.ts');

  const modal = page.locator('.popup-forward.active');
  await expect(modal).toBeVisible();
  await expect(modal.locator('.popup-title')).toHaveText(/Share to/i);
  await expect(modal.getByTestId('forward-share-search')).toBeVisible();
  await expect(modal.locator('.selector-search .selector-user')).toHaveCount(0);
  await expect(modal.getByTestId('forward-share-folder-filters')).toBeAttached();
  await expect(modal.getByTestId('forward-share-recipient-list')).toBeVisible();
  await expect(modal.locator('.selector-recipient-grid-card')).toHaveCount(1);
  await expect(modal.locator('.selector-recipient-grid-avatar')).toBeVisible();
  await expect(modal.locator('.popup-footer')).toBeVisible();

  const recipient = modal.locator('.selector-recipient-grid-card').first();
  await expect(recipient.locator('input[type="checkbox"]')).not.toBeChecked();
  await recipient.click();
  await expect(recipient.locator('input[type="checkbox"]')).toBeChecked();
  await expect(recipient.locator('.selector-recipient-grid-selection')).toBeVisible();
  await expect(recipient).toHaveAttribute('aria-pressed', 'true');
  await expect(modal.getByRole('button', {name: /Send/i})).toBeVisible();
  await recipient.click();
  await expect(recipient.locator('input[type="checkbox"]')).not.toBeChecked();
  await expect(recipient.locator('.selector-recipient-grid-selection')).not.toBeVisible();
  await expect(recipient).toHaveAttribute('aria-pressed', 'false');
  await expect(modal).toBeVisible();

  expect(runtimeErrors).toEqual([]);
});
