import {expect, test} from '../telegram';
import {installBrowserCamera} from '../../../src/tests/fakes/media';
import {openSettings} from '../settings/helpers';

test('scans another desktop login screen and asks before linking it', async({browser, page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  await page.addInitScript(installBrowserCamera);
  const url = await boot([alice]);
  const settings = await openSettings(page);
  await settings.getByTestId('settings-row-active-sessions').click();
  await page.getByTestId('link-device').click();
  await expect(page.locator('.popup-scan-device video')).toHaveJSProperty('readyState', 4);
  const desktop = await browser.newPage();
  try {
    await desktop.goto(url);
    const qr = desktop.locator('canvas[class*=qrCanvas]');
    await expect(qr).toBeVisible();
    const image = await qr.screenshot();
    await page.evaluate((src) => window.presentCameraImage(src), 'data:image/png;base64,' + image.toString('base64'));
    await expect(page.locator('.popup-link-device')).toBeVisible();
    expect(await page.evaluate(() => window.cameraTrack.readyState)).toBe('ended');
    expect(telegram.requestsOf('auth.acceptLoginToken')).toHaveLength(0);
    await page.locator('.popup-link-device .popup-button', {hasText: 'Link Desktop Device'}).click();
    await expect(page.getByTestId('active-sessions-other-section')).toContainText('Desktop');
    expect(telegram.requestsOf('auth.acceptLoginToken')).toHaveLength(1);
  } finally {
    await desktop.close();
  }
});
