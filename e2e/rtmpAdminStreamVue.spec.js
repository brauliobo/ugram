import {expect, test} from './fixtures';

test('mounts and cleans up the native RTMP admin stream panel', async ({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async (modulePath) => {
    const {mountAdminStreamE2E} = await import(modulePath);
    mountAdminStreamE2E();
  }, '/src/components/rtmp/adminStreamE2eHarness.js');

  const panel = page.getByTestId('rtmp-admin-stream');
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('rtmp-admin-stream-url')).toContainText('rtmp://example.test/live');
  await expect(panel.getByTestId('rtmp-admin-stream-key')).toHaveText(/·+/);
  await panel.getByTestId('rtmp-admin-stream-show-key').click();
  await expect(panel.getByTestId('rtmp-admin-stream-key')).toContainText('stream-secret');

  await page.evaluate(() => window.__rtmpAdminStreamE2E.destroy());
  await expect(page.locator('.rtmp-admin-stream-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
