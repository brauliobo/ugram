import {expect, test} from './fixtures';

async function mountDataStorage(page) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => !('serviceWorker' in navigator) || navigator.serviceWorker.controller);
  await page.evaluate(async modulePath => {
    const {mountDataStorageE2E} = await import(modulePath);
    mountDataStorageE2E();
  }, '/src/components/vueTabs/dataStorageE2eHarness.js');
}

test('navigates every Data and Storage route and persists download controls', async({page, runtimeErrors}) => {
  await mountDataStorage(page);
  await expect(page.getByTestId('data-storage-settings')).toBeVisible();
  await page.evaluate(() => window.__dataStorageE2E.finishLoad());
  await expect(page.getByTestId('storage-quota-cached-files')).toContainText('100');

  await page.getByTestId('data-storage-photos').click();
  await expect(page.getByTestId('auto-download-photo-settings')).toBeVisible();
  const contacts = page.getByTestId('auto-download-photo-contacts');
  const originalContacts = await contacts.isChecked();
  await page.locator('label.row-clickable').filter({has: contacts}).click();
  await page.getByTestId('auto-download-back').click();
  await page.getByTestId('data-storage-photos').click();
  await expect(page.getByTestId('auto-download-photo-contacts')).toBeChecked({checked: !originalContacts});

  await page.getByTestId('auto-download-back').click();
  await page.getByTestId('data-storage-videos').click();
  await expect(page.getByTestId('auto-download-video-settings')).toBeVisible();
  await page.getByTestId('auto-download-back').click();
  await page.getByTestId('data-storage-files').click();
  const size = page.getByTestId('auto-download-file-size-input');
  await size.fill('0.75');
  await page.getByTestId('auto-download-back').click();
  await expect.poll(() => page.evaluate(() => window.__dataStorageE2E.getSettings().autoDownloadNew.file_size_max)).toBeGreaterThan(512 * 1024);

  expect(runtimeErrors).toEqual([]);
});

test('shows async cache progress, localizes direction and stays responsive', async({page, runtimeErrors}) => {
  await mountDataStorage(page);
  await expect(page.getByTestId('storage-quota-cached-files')).toContainText('Loading');
  await page.evaluate(() => window.__dataStorageE2E.finishLoad());
  await expect(page.getByTestId('storage-quota-cached-files')).toContainText('100');

  const clearFiles = page.getByTestId('storage-quota-clear-files');
  await clearFiles.click();
  await expect(clearFiles).toBeDisabled();
  await expect.poll(() => page.evaluate(() => window.__dataStorageE2E.clearFilesCount)).toBe(1);
  await page.evaluate(() => window.__dataStorageE2E.finishClearFiles());
  await expect(clearFiles).toBeEnabled();
  await expect(page.getByTestId('storage-quota-cached-files')).toContainText('0');

  await page.evaluate(() => window.__dataStorageE2E.setLocale({isRTL: true, prefix: 'RTL '}));
  await expect(page.getByTestId('data-storage-settings')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('data-storage-auto-download')).toContainText('RTL AutomaticMediaDownload');

  for(const width of [390, 768, 1200]) {
    await page.setViewportSize({width, height: 800});
    await expect(page.getByTestId('data-storage-e2e-shell')).toBeVisible();
    expect(await page.getByTestId('data-storage-e2e-shell').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  }

  await page.evaluate(() => window.__dataStorageE2E.destroy());
  await expect(page.locator('.data-storage-e2e-host')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__dataStorageE2E.disposeCount)).toBe(1);
  expect(runtimeErrors).toEqual([]);
});
