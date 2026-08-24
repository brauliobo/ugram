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
  await expect(modal.getByTestId('forward-share-folder-filters')).toBeAttached();
  await expect(modal.getByTestId('forward-share-recipient-list')).toBeVisible();
  await expect(modal.locator('.selector-recipient-grid-card')).toHaveCount(1);
  await expect(modal.locator('.selector-recipient-grid-avatar')).toBeVisible();
  await expect(modal.locator('.popup-footer')).toBeVisible();

  expect(runtimeErrors).toEqual([]);
});
