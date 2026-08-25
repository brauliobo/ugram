import {expect, test} from '@playwright/test';

const APP_QUERY = '?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

test('mounts and disposes shared content/media native owners in Chromium', async({page}) => {
  const runtimeErrors = [];
  page.on('console', (message) => {
    if(message.type() === 'error') runtimeErrors.push(message.text());
  });
  page.on('pageerror', (error) => runtimeErrors.push(error.stack || error.message));
  await page.goto(`/${APP_QUERY}`);
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(async() => {
    const {mountSharedContentMediaE2eHarness} = await import('/src/components/sharedContentMediaE2eHarness.js');
    mountSharedContentMediaE2eHarness();
    const {openInAppBrowser} = await import('/src/components/browser.js');
    const content = document.createElement('div');
    content.dataset.testid = 'shared-content-media-browser-page';
    content.textContent = 'Browser lifecycle';
    openInAppBrowser({title: 'Native Browser', content, dispose: () => content.remove()});
  });
  await expect(page.getByTestId('shared-content-media-host')).toBeVisible();
  await expect(page.getByTestId('shared-content-media-badge')).toHaveText('3');
  await expect(page.getByTestId('shared-content-media-browser-page')).toBeVisible();
  await page.evaluate(async() => {
    const module = await import('/src/components/browser.js');
    module.lastContext?.destroy();
    window.__sharedContentMediaE2E.destroy();
  });
  await expect(page.locator('.shared-content-media-e2e-host')).toHaveCount(0);
  await expect(page.locator('[data-testid="in-app-browser"]')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
