import {expect, test} from './fixtures';

const url = '/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

async function mount(page) {
  await page.goto(url, {waitUntil: 'domcontentloaded'});
  await page.evaluate(async() => {
    const {mountStarGiftsE2E} = await import('/src/components/stargifts/stargiftsE2eHarness.js');
    mountStarGiftsE2E();
  });
  await expect(page.getByTestId('stargifts-e2e')).toBeVisible({timeout: 20_000});
}

test('mounts star-gift inventory, transfer preview, backdrop, badge, and price confirmation', async({page}) => {
  await mount(page);
  const e2e = page.getByTestId('stargifts-e2e');
  await expect(e2e.getByTestId('stargifts-grid')).toBeVisible();
  await expect(e2e.getByTestId('stargift-grid-item')).toHaveAttribute('data-stargift-grid-item', '42');
  await expect(e2e.getByTestId('stargift-transfer-preview')).toBeVisible();
  await expect(e2e.getByTestId('stargift-backdrop').last()).toBeAttached();
  await expect(e2e.getByTestId('stargift-badge').last()).toContainText('Badge');

  await e2e.getByTestId('stargift-grid-item').click();
  expect(await page.evaluate(() => window.__stargiftsE2E.getState())).toMatchObject({openCount: 1, resendCount: 0});
  await page.getByTestId('price-change-resend').click();
  expect(await page.evaluate(() => window.__stargiftsE2E.getState())).toMatchObject({openCount: 1, resendCount: 1});
  await page.evaluate(() => window.__stargiftsE2E.unmount());
  await expect(page.getByTestId('stargifts-e2e')).toHaveCount(0);
});
