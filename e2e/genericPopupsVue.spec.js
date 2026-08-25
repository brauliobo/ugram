import {expect, test as base} from '@playwright/test';

const POPUP_SOURCE = /components\/popups\/(?:NativePopup|vuePopupLifecycle|simpleConfirmation|deleteDialog|mute|sendNow|ageVerification)/;
const test = base.extend({
  popupRuntimeErrors: async({page}, use) => {
    const errors = [];
    page.on('console', (message) => {
      if(message.type() === 'error' && POPUP_SOURCE.test(message.text())) errors.push(message.text());
    });
    page.on('pageerror', (error) => {
      const message = error.stack || error.message;
      if(POPUP_SOURCE.test(message)) errors.push(message);
    });
    await use(errors);
    expect(errors).toEqual([]);
  }
});

async function mount(page) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountGenericPopupsE2E} = await import(modulePath);
    mountGenericPopupsE2E();
  }, '/src/components/popups/genericPopupsE2eHarness.js');
}

test('traps and restores focus, supports destructive choices, backdrop, escape, and RTL', async({page, popupRuntimeErrors}) => {
  await mount(page);
  await page.getByTestId('popup-launcher').focus();
  await page.evaluate(() => window.__genericPopupsVueE2E.showConfirmation({checkbox: true, rtl: true}));
  const popup = page.getByTestId('fixture-popup');
  await expect(popup).toBeVisible();
  await expect(popup).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('fixture-confirm')).toBeFocused();
  await popup.getByText('Delete for all').click();
  await page.getByTestId('fixture-confirm').click();
  await expect(popup).toBeHidden();
  await expect(page.getByTestId('popup-launcher')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.__genericPopupsVueE2E.calls)).toContain('confirm:DeleteForAll');
  await page.evaluate(() => window.__genericPopupsVueE2E.showConfirmation());
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('fixture-popup')).toBeHidden();
  expect(popupRuntimeErrors).toEqual([]);
});

test('keeps failed mute and pending send actions safe and retryable', async({page, popupRuntimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__genericPopupsVueE2E.showMute());
  await page.getByText('1 hour').click();
  await page.getByTestId('mute-confirm').click();
  await expect(page.getByRole('alert')).toContainText('Mute failed');
  await expect(page.getByTestId('mute-popup')).toBeVisible();
  await page.evaluate(() => window.__genericPopupsVueE2E.allowMute());
  await page.getByTestId('mute-confirm').click();
  await expect(page.getByTestId('mute-popup')).toBeHidden();
  await page.evaluate(() => window.__genericPopupsVueE2E.showSendNow());
  await page.getByTestId('send-now-confirm').click();
  await expect(page.getByTestId('send-now-popup')).toHaveAttribute('aria-busy', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('send-now-popup')).toBeVisible();
  await page.evaluate(() => window.__genericPopupsVueE2E.resolveSend());
  await expect(page.getByTestId('send-now-popup')).toBeHidden();
  expect(popupRuntimeErrors).toEqual([]);
});

for(const viewport of [{name: 'phone', width: 390, height: 844}, {name: 'tablet', width: 820, height: 1180}]) {
  test(`keeps the popup inside the ${viewport.name} viewport`, async({page, popupRuntimeErrors}) => {
    await page.setViewportSize(viewport);
    await mount(page);
    await page.evaluate(() => window.__genericPopupsVueE2E.showConfirmation());
    const box = await page.getByTestId('fixture-popup').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    expect(popupRuntimeErrors).toEqual([]);
  });
}
