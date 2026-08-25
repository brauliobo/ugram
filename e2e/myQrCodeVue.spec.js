import {expect, test as base} from '@playwright/test';

const SOURCE = /components\/popups\/(?:MyQrCode|myQrCode)/;
const test = base.extend({
  runtimeErrors: async({page}, use) => {
    const errors = [];
    page.on('console', (message) => {
      if(message.type() === 'error' && SOURCE.test(message.text()))
        errors.push(message.text());
    });
    page.on('pageerror', (error) => {
      const message = error.stack || error.message;
      if(SOURCE.test(message))
        errors.push(message);
    });
    await use(errors);
    expect(errors).toEqual([]);
  }
});

async function mount(page) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountMyQrCodeE2E} = await import(modulePath);
    mountMyQrCodeE2E();
  }, '/src/components/popups/myQrCodeE2eHarness.js');
}

test('owns focus, keyboard traversal, Escape, backdrop, accessibility, and restoration', async({page, runtimeErrors}) => {
  await mount(page);
  const launcher = page.getByTestId('my-qr-launcher');
  await launcher.focus();
  await page.evaluate(() => window.__myQrCodeE2E.open());
  const popup = page.getByTestId('fixture-my-qr');
  await expect(popup).toBeVisible();
  await expect(popup).toHaveAttribute('role', 'dialog');
  await expect(popup).toHaveAttribute('aria-modal', 'true');
  await expect(popup).toHaveAccessibleName('QR Code');
  await expect(popup.getByRole('button', {name: 'Close'})).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByTestId('my-qr-copy')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(popup).toBeHidden();
  await expect(launcher).toBeFocused();

  await page.evaluate(() => window.__myQrCodeE2E.open());
  const overlay = page.getByTestId('fixture-my-qr-overlay');
  await overlay.click({position: {x: 3, y: 3}});
  await expect(page.getByTestId('fixture-my-qr')).toBeHidden();
  expect(runtimeErrors).toEqual([]);
});

test('renders and copies the export while theme and night controls stay reactive', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__myQrCodeE2E.open());
  await expect(page.getByTestId('my-qr-layout')).toHaveClass(/ready/);
  const canvas = page.getByTestId('my-qr-canvas');
  await expect(canvas).toHaveAttribute('width', '752');
  await expect(canvas).toHaveAttribute('height', '944');
  await page.getByTestId('my-qr-theme-blue').click();
  await page.getByTestId('my-qr-night-mode').click();
  await expect(page.getByTestId('my-qr-night-mode')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('my-qr-copy').click();
  await expect.poll(() => page.evaluate(() => window.__myQrCodeE2E.calls)).toContain('copy:image/png:https://t.me/alice');
  await expect(page.getByTestId('fixture-my-qr')).toBeVisible();
  expect(runtimeErrors).toEqual([]);
});

test('mirrors logical header geometry in RTL', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__myQrCodeE2E.open(true));
  const popup = page.getByTestId('fixture-my-qr');
  await expect(popup).toHaveAttribute('dir', 'rtl');
  const close = await popup.getByRole('button', {name: 'Close'}).boundingBox();
  const mode = await page.getByTestId('my-qr-night-mode').boundingBox();
  expect(close.x).toBeGreaterThan(mode.x);
  expect(runtimeErrors).toEqual([]);
});

for(const viewport of [{name: 'phone', width: 390, height: 844}, {name: 'tablet', width: 820, height: 1180}]) {
  test(`keeps the QR dialog inside ${viewport.name} geometry`, async({page, runtimeErrors}) => {
    await page.setViewportSize(viewport);
    await mount(page);
    await page.evaluate(() => window.__myQrCodeE2E.open());
    const box = await page.getByTestId('fixture-my-qr').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    expect(runtimeErrors).toEqual([]);
  });
}
